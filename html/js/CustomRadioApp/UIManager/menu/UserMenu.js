import EventManager from '../../EventManager/EventManager.js';
import Toast from '../../Toast/Toast.js';
import DupDialog from '../dialogs/DupDialog.js';
import ConfirmationDialog from '../dialogs/ConfirmationDialog.js';

import sleep from '../../utils/sleep.js';
import raf from '../../utils/raf.js';
import post_options from '../../utils/post_options.js';
import txtDownloadUrl from '../../utils/txtDownloadUrl.js';
import { qs, qsAll } from '../../utils/querySelectors.js';
import { t } from '../../utils/i18n.js';

const NAMESPACE = {
  backdropClick: 'backdrop-click',
  menuButton: 'menu-button'
};

/**
 * creates a user image element
 * 
 * @private
 * @function
 * 
 * @param {Object} user
 * @param {String} user.picture
 * @param {Number} size
 * @returns {HTMLElement}
 */
function userImage({ picture }, size) {
  if (!picture) return;
  const img = document.createElement('img');
  img.src = picture;
  img.alt = 'user profile picture';
  img.width = size;
  return img;
}

/**
 * runs an endpoint cmd
 * 
 * @param {String} cmd 
 */
async function run(cmd) {
  try {
    const res = await fetch(cmd, post_options());
    if (!res.ok) throw new Error('api failure');
    const { message } = await res.json();
    new Toast(message);
  } catch (e) {
    new Toast(`${cmd} failed: ${e}`);
  }
}

/**
 * Redirects
 *
 * @returns {void}
 */
function redirect(path) {
  try {
    window.location.href = new URL(
      path,
      window.location.origin
    ).toString();
  } catch (e) {
    console.error('redirect failed: ', e);
  }
}

/**
 * post redirect
 * 
 * @param {*} path
 * @param {*} data 
 * 
 * @returns {void}
 */
function redirectPost(path, data = {}) {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = new URL(
    path,
    window.location.origin
  ).toString();

  for (const [key, value] of Object.entries(data)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = key;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}

/**
 * opens the dashboard page in a sererate window
 * 
 * @function
 */
function dashboard() {
  try {
    const url = new URL('/dashboard', window.location.origin);
    window.open(
      url.toString(),
      "_blank",
      "noopener,noreferrer"
    );
  } catch (e) {
    new Toast('Failed to open dashboard');
    console.error(e);
  }
}

export default class UserMenu {
  #em = new EventManager();

  #shareButton;
  #userMenuButton;
  #userAvatar;
  #firstname;
  #lastname;
  #shareInput;
  #userMenu;
  #dupDialog;

  constructor({
    userMenuButton,
    userMenu,
    loginButton,
    logoutButton,
    signupButton,
    addAlertButton,
    dupButton,
    updateButton,
    scrapeButton,
    shareButton,
    dashboardButton,
    userAvatar,
    firstname,
    lastname,
    shareInput,
    deleteAcc
  }) {
    const required = [
      userMenu,
      userMenuButton,
      userAvatar,
      firstname,
      lastname
    ];

    if (required.some(el => !(el instanceof HTMLElement))) {
      throw new Error('Initialization failed — missing Menu DOM elements.');
    }

    this.#userMenu = userMenu;
    this.#userMenuButton = userMenuButton;
    this.#userAvatar = userAvatar;
    this.#firstname = firstname;
    this.#lastname = lastname;

    this.#shareButton = shareButton;
    this.#shareInput = shareInput;

    const buttons = [
      {
        el: loginButton,
        fn: _ => redirect('/auth')
      }, {
        el: signupButton,
        fn: _ => redirect('/auth/signup')
      }, {
        el: logoutButton,
        fn: _ => redirect('/auth/logout')
      }, {
        el: dashboardButton,
        fn: _ => dashboard()
      }, {
        el: addAlertButton,
        fn: _ => redirect('/alerts/add')
      }, {
        el: dupButton,
        fn: _ => this.#openDuplicates()
      }, {
        el: updateButton,
        fn: _ => run('/stations/update')
      }, {
        el: scrapeButton,
        fn: _ => run('/stations/scrape')
      }, {
        el: userMenuButton,
        fn: () => this.open()
      }, {
        el: deleteAcc,
        fn: _ => new ConfirmationDialog(
          t('delAcc'),
          () => redirectPost('/user/delete')
        )
      }
    ];

    const menuButtons = [...qsAll('.menu-button')].map(el => ({
      el,
      fn: () => this.close()
    }));

    try {
      if (qs('#duplicates')) this.#dupDialog = new DupDialog('#duplicates');

      for (const { el, fn } of [...buttons, ...menuButtons]) {
        if (!el) continue;
        if (this.#em.add(el, EventManager.types.click, fn, true, NAMESPACE.menuButton) < 0) {
          throw new Error(`Failed registering click event`);
        }
      }
      this.loadUser(window.user);
    } catch(err) {
      this.destroy();
      throw new Error('UserMenu initialization failed', {
        cause: err,
      });
    }
  }

  loadUser(user) {
    if (!user) return;

    const small = userImage(user, 24);
    const big = userImage(user, 70);

    if (big) this.#userAvatar.replaceChildren(big);
    if (small) this.#userMenuButton.replaceChildren(small);

    this.#firstname.textContent = user.firstName;
    this.#lastname.textContent = user.lastName;

    if (!this.#shareInput) return;
    this.#shareInput.value = txtDownloadUrl();
  }

  #openDuplicates() {
    this.#dupDialog?.open();
  }

  loadShareButton() {
    this.#shareButton.style.display = 'flex';
  }

  /**
   * Toggles the user menu open/close state
   *
   * @function
   * 
   * @param {Event} ev
   * @returns {void}
   */
  async open(ev) {
    if (qs('.backdrop')) return;
    const $backdrop = document.createElement('div');
    $backdrop.classList.add('backdrop');
    this.#em.add($backdrop, EventManager.types.click, _ => this.close(), null, NAMESPACE.backdropClick);
    document.body.appendChild($backdrop);

    const { top } = this.#userMenuButton.getBoundingClientRect();
    const left = 8;
    this.#userMenu.style.top = `${top + 8}px`;
    this.#userMenu.style.left = `${left}px`;
    await sleep(20);
    await raf();
    $backdrop.setAttribute('visible', true);
    this.#userMenu.setAttribute('open', true);
  }


  /**
   * Closes the user menu
   * 
   * @function
   * 
   * @returns {void}
   */
  async close() {
    const $bd = qs('.backdrop');
    if (!$bd) return;
    let timeoutID = null;
    const cleanup = () => {
      if (timeoutID) clearTimeout(timeoutID);
      if (!$bd) return;
      this.#em.removeByNamespace(NAMESPACE.backdropClick);
      $bd.remove();
    };
    this.#em.add($bd, EventManager.types.transitionend, _ => cleanup(), null, NAMESPACE.backdropClick);
    await raf();
    this.#userMenu.removeAttribute('open');
    $bd.removeAttribute('visible');
    timeoutID = setTimeout(() => cleanup(), 300);
  }

  destroy() {
    this.#em.removeAll();
    this.#dupDialog?.destroy();
  }
}