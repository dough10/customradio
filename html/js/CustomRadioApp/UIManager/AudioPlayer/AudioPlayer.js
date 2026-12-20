import Toast from '../../Toast/Toast.js';
import EventManager from '../../EventManager/EventManager.js';
import Notifications from '../../Notifications/Notifications.js';
import PlayReporter from './PlayReporter/PlayReporter.js';
import TimeoutManager from '../../utils/TimeoutManager.js';

import sleep from '../../utils/sleep.js';
import debounce from '../../utils/debounce.js';
import { t } from '../../utils/i18n.js';
import hapticFeedback from '../../utils/hapticFeedback.js';
import selectors from '../../selectors.js';
import isValidURL from '../../utils/URL.js';
import { qs, qsAll } from '../../utils/querySelectors.js';

const PAUSE_TIMER_DURATION = 10000;
const VOLUME_DEBOUNCE_DURATION = 1000;
const PLAY_DEBOUNCE_DURATION = 100;

/**
 * AudioPlayer class
 * responsable for managing HTML <audio> element
 * as well as managing UI elements for the audio tag
 */
export default class AudioPlayer {
  /** 
   * @type {Number} used to UI pause timeout (ui is hidden)
   */
  pauseTimer = 0;
  
  /** 
   * @type {String} page original title
   */
  #OGTitle = document.title;

  #em = new EventManager();

  #timeouts = new TimeoutManager();

  #notifications = null;

  #bouncedToggle = debounce(this.#togglePlay, PLAY_DEBOUNCE_DURATION);

  #saveVolume = debounce(value => localStorage.setItem('volume', value), VOLUME_DEBOUNCE_DURATION);

  #reporter = null;
  
  $player = new Audio();

  constructor(notifications = null) {
    this.$icon = qs(selectors.icon);
    this.$playerElement = qs(selectors.player);
    this.$name = qs(selectors.name);
    this.$smallButton = qs(selectors.smallButton);

    const required = [
      this.$icon,
      this.$playerElement,
      this.$name,
      this.$smallButton,
    ];

    if (required.some(el => !el)) {
      throw new Error("Initialization failed — missing DOM elements.");
    }

    this.#bindPlayerEvents();
    
    this.#notifications = notifications || new Notifications();
  
    this.#timeouts.set('start-up', () => this.#offerResume(), 1000);
  }

  /**
   * returns the current playing element in the UI
   * 
   * @private
   * @returns {HTMLElement|null}
   */
  get $currentPlayingElement() {
    return qs(selectors.playingURL(this.$player.src));
  }
  
  /**
   * Offers the user to resume the last played station
   * 
   * @private
   * @function
   * 
   * @returns {Void}
   */
  #offerResume() {
    this.#timeouts.clear('start-up');

    const lastPlayed = localStorage.getItem('lastStation');
    if (!lastPlayed || !isValidURL(lastPlayed)) return;

    const stationPlayButton = qs(selectors.lastPlayedURL(lastPlayed));
    if (!stationPlayButton) return;
    
    const stationName = stationPlayButton.parentElement.dataset.name;
    new Toast(
      t('lastPlayedStation', stationName),
      5, 
      _ => stationPlayButton.click(), 
      t('resume')
    );
  }

  /**
   * checks if the element is currently focused
   * 
   * @private
   * @function
   * 
   * @param {HTMLElement} element 
   * 
   * @returns {Boolean}
   */
  #isInteractive(element) {
    const _selectors = [
      selectors.filter,
      selectors.infoButton,
      selectors.add,
      selectors.downloadButton,
    ];
    return _selectors.some(selector => qs(selector) === element);
  }

  /**
   * binds player events to the audio player
   * 
   * @private
   * @function
   * 
   * @returns {void}
   */
  #bindPlayerEvents() {
    this.$player.onwaiting = this.#onwaiting.bind(this);
    this.$player.onplaying = this.#onplaying.bind(this);
    this.$player.onplay = this.#onplay.bind(this);
    this.$player.onpause = this.#onpause.bind(this);
    this.$player.ontimeupdate = this.#ontimeupdate.bind(this);
    this.$player.onerror = this.#playingError.bind(this);
  }

  /**
   * handles audio playback errors
   * 
   * @private
   * @function
   */
  #playingError() {
    const code = this.$player.error?.code;
    const msg = {
      1: 'MEDIA_ERR_ABORTED',
      2: 'MEDIA_ERR_NETWORK',
      3: 'MEDIA_ERR_DECODE',
      4: 'MEDIA_ERR_SRC_NOT_SUPPORTED',
    }[code] || 'Unknown error';
    new Toast(t('playingError', msg), 3);
  }

  /**
   * audio buffering callback
   * 
   * @private
   * @function
   *  
   * @returns {void}
   */
  #onwaiting() {
    this.$icon.setAttribute('d', 'M480-160q-134 0-227-93t-93-227q0-134 93-227t227-93q69 0 132 28.5T720-690v-110h80v280H520v-80h168q-32-56-87.5-88T480-720q-100 0-170 70t-70 170q0 100 70 170t170 70q77 0 139-44t87-116h84q-28 106-114 173t-196 67Z');
    this.$icon.parentElement.classList.add('spin');
    this.#reporter?.pause();
  }

  /**
   * audio playing callback
   * 
   * @private
   * @function
   *  
   * @returns {void}
   */
  #onplaying() {
    this.$icon.parentElement.classList.remove('spin');
    this.$icon.setAttribute('d', 'M520-200v-560h240v560H520Zm-320 0v-560h240v560H200Zm400-80h80v-400h-80v400Zm-320 0h80v-400h-80v400Zm0-400v400-400Zm320 0v400-400Z');
    this.#reporter?.resume();
  }

  /**
   * audio play back started
   * 
   * @private
   * @function
   *  
   * @returns {void}
   */
  #onplay() {
    document.title = t('playing', this.$name.textContent);
    this.#timeouts.clear('pause-timer');
  }

  /**
   * audio paused callback
   * 
   * @private
   * @function
   *  
   * @returns {void}
   */
  #onpause() {
    document.title = this.#OGTitle;
    this.#timeouts.set('pause-timer', () => this.#clearPlaying(), PAUSE_TIMER_DURATION);
    this.$icon.parentElement.classList.remove('spin');
    this.$icon.setAttribute('d', 'M320-200v-560l440 280-440 280Zm80-280Zm0 134 210-134-210-134v268Z');
    this.#reporter?.pause();
  }

  /**
   * player.currentTime updated
   * ensures that the current playing station is marked as such
   * and mini player is marked as playing
   * 
   * @private
   * @function
   * 
   * @returns {void} 
   */
  #ontimeupdate() {
    !this.$playerElement?.hasAttribute('playing') ? this.$playerElement?.toggleAttribute('playing') : null;
 
    const currentPlayingElement = this.$currentPlayingElement;

    // already marked as playing
    if (currentPlayingElement && currentPlayingElement.hasAttribute('playing')) return;
    
    // unmark last stream
    const last = qs(selectors.playingStation);
    if (last) last.removeAttribute('playing');
    
    // playback stopped
    if (!currentPlayingElement) return;

    currentPlayingElement.toggleAttribute('playing');
  }

  /**
   * scrolls UI to current playing station if in list
   * 
   * @private
   * @function
   * 
   * @returns {void}
   */
  #scrollToStation() {
    const currentPlayingElement = this.$currentPlayingElement;
    if (!currentPlayingElement) return;
    currentPlayingElement.scrollIntoView({
      behavior: 'smooth',
      block: 'start'
    })
  }

  /**
   * attempts to check if volume can be changed. 
   * used to hide volume slider on mobile devices.
   * 
   * @private
   * @function
   * 
   * @param {HTMLElement} volumeElement
   * 
   * @returns {Boolean} 
   */
  async #canChangeVol() {
    const initialVolume = this.$player.volume;
    this.$player.volume = 0.1;
    await sleep(100);
    const volumeChanged = this.$player.volume !== initialVolume;
    this.$player.volume = initialVolume;
    return volumeChanged;
  }

  /**
   * player volume slider
   * 
   * @private
   * @function
   * 
   * @returns {void}
   */
  #setVolumeSliderPosition() {
    const slider = qs(selectors.volumeSlider);
    slider.value = localStorage.getItem('volume') ?? 100;
    this.$player.volume = slider.value / 100;
  }

  /**
   * hides volume slider when user is on mobile device
   */
  #hideVolumeSlider() {
    const volumeElement = qs(selectors.volume);
    volumeElement.style.display = 'none';
  }

  /**
   * set the volume on change
   * 
   * @private
   * @function
   * 
   * @param {Event} ev 
   */
  #setVolume(ev) {
    const slider = ev.target;
    this.$player.volume = slider.value / 100;
    this.#saveVolume(slider.value);
  }

  /**
   * Toggles the play/pause state of the audio player.
   * 
   * @private
   * @function
   * 
   * @returns {void}
   */
  #togglePlay() {
    hapticFeedback();
    this.$player.paused ? this.$player.play() : this.$player.pause();
  }

  /**
   * default metadata for Media Session API
   * 
   * @private
   * @function
   * 
   * @param {Object} station - The station object containing metadata.
   * @param {String} station.name - The name of the station.
   * @param {String} station.bitrate - The bitrate of the station.
   * 
   * @return {Object} - Default metadata object for the Media Session API.
   * @example
   * _defaultMetadata({ name: 'My Station', bitrate: 128 });
   * // Returns:
   * // {
   * //   title: 'My Station - 128kbps',
   * //   artist: 'customradio.dough10.me',
   * //   album: 'Live Stream',
   * //   artwork: [
   * //     { src: '/android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
   * //     { src: '/android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
   * //   ],
   * // }
   */
  #metadata({ name, bitrate }) {
    console.count('metadata created');
    return {
      title: `${name} - ${bitrate === 0 ? '???' : bitrate}kbps`,
      artist: location.host,
      album: 'Live Stream',
      artwork: [
        { 
          src: '/android-chrome-192x192.png',
          sizes: '192x192',
          type: 'image/png'
        },
        { 
          src: '/android-chrome-512x512.png',
          sizes: '512x512',
          type: 'image/png'
        },
      ],
    };
  }

  /**
   * Updates the Media Session API metadata and action handlers.
   * 
   * @private
   * @function
   * 
   * @param {Object} station - The station object containing metadata.
   * @param {String} station.name - The name of the station.
   * @param {Number} station.bitrate - The bitrate of the station.
   */
  #updateMediaSession(station) {
    if (!('mediaSession' in navigator)) return;

    // Set media metadata
    navigator.mediaSession.metadata = new MediaMetadata(this.#metadata(station));

    // Set media session action handlers
    navigator.mediaSession.setActionHandler('play', () => this.$player.play());
    navigator.mediaSession.setActionHandler('pause', () => this.$player.pause());
  }

  /**
   * play
   * 
   * @public
   * @function
   * 
   * @param {Object} station
   * @param {String} station.id - The id of the station. 
   * @param {String} station.url - The url of the station.
   * @param {String} station.name - station's name
   * @param {Number} station.bitrate - streams bitrate
   * 
   * @returns {void} 
   */
  playStream({id, url, name, bitrate}) {
    if (!id || !url || !name) {
      console.error('Invalid station data:', { id, url, name, bitrate });
      new Toast(t('invalidStation'), 3);
      return;
    }
    
    document.title = t('playing', name);
    this.$name.textContent = name;
    qs(selectors.bitrate).textContent = `${bitrate === 0 ? '???' : bitrate}kbps`;

    if (!this.$playerElement.hasAttribute('playing')) this.$playerElement.toggleAttribute('playing');

    this.$player.dataset.id = id;
    this.$player.src = url;
    this.$player.load();
    this.$player.play();

    this.#updateMediaSession({ name, bitrate });

    localStorage.setItem('lastStation', url);

    if (this.#reporter) this.#reporter.destroy();
    this.#reporter = new PlayReporter(id);

    if (!this.#notifications) return;
    this.#notifications.requestPermission();
    this.#notifications.nowPlaying(name);
  }

  /**
   * clears interface of playing stream
   * 
   * @private
   * @function
   * 
   * @returns {void}
   */
  #clearPlaying() {
    this.$playerElement.removeAttribute('playing');
    const allStations = qsAll(selectors.stations);
    allStations.forEach(el => el.removeAttribute('playing'));
    this.currentPlayingElement = null;
    if (this.#reporter) this.#reporter.playStopped();
    localStorage.removeItem('lastStation');
  }

  /**
   * handles offline state
   * 
   * @private
   * @function
   * 
   * @returns {void}
   */
  #handleOffline() {
    if (!this.$playerElement.hasAttribute('playing')) return;
    new Toast(t('offline'), 1.5);
  }

  /**
   * handles online state
   * 
   * @private
   * @function
   * 
   * @returns {void}
   */
  #handleOnline() {
    if (!this.$playerElement.hasAttribute('playing')) return;
    new Toast(t('online'), 1.5);
    this.$player.src = this.$player.src;
    this.$player.load();
    this.$player.play();
  }

  /**
   * keypress callback function
   * 
   * @private
   * @function
   * 
   * @param {Event} ev 
   */
  #onKeyPress(ev) {
    if (this.#isInteractive(document.activeElement)) return;
    const dialogs = Array.from(qsAll('dialog'));
    if (dialogs.some(dialog => dialog.open)) return;
    switch (ev.code) {
      case 'Space': 
        ev.preventDefault();
        if (this.$player.src) this.#bouncedToggle();
        break;
    }
  }

  /**
   * remove event listeners
   * 
   * @public
   * @function
   */
  destroy() {
    this.#em.removeAll();

    this.#reporter?.destroy();

    this.#timeouts.clearAll();
    
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', null);
      navigator.mediaSession.setActionHandler('pause', null);
    }    
  }

  /**
   * loads player into document
   * 
   * @public
   * @function
   */
  async init() {
    qs('body').append(this.$player);
    
    (await this.#canChangeVol()) ? this.#setVolumeSliderPosition() : this.#hideVolumeSlider();

    const listeners = [
      {
        el: window, 
        type: EventManager.types.offline, 
        fn: () => this.#handleOffline()
      }, {
        el: window, 
        type: EventManager.types.online, 
        fn: () => this.#handleOnline()
      }, {
        el: window, 
        type: EventManager.types.keypress, 
        fn: (ev) => this.#onKeyPress(ev)
      }, {
        el: this.$name, 
        type: EventManager.types.click, 
        fn: ev => this.#scrollToStation(ev)
      }, {
        el: this.$smallButton, 
        type: EventManager.types.click, 
        fn: () => this.#togglePlay()
      }, {
        el: qs(selectors.volumeSlider),
        type: EventManager.types.input,
        fn: ev => this.#setVolume(ev),
        options: { 
          passive: true
        }
      }
    ];

    for (const { el, type, fn, options } of listeners) {
      if (this.#em.add(el, type, fn, options) < 0) 
        throw new Error(`Failed adding ${type} listener for: ${el.id || el.className}`);
    }
  }
}