import Toast from '../Toast/Toast.js';
import RequestsChart from '../Charts/RequestsChart.js';
import EventManager from '../EventManager/EventManager.js';

import { qs, qsAll } from './querySelectors.js';
import formatNumber from './formatNumber.js';
import { updateTexts } from './updateTexts.js';
import insertLoadingAnimation from '../UIManager/helpers/insertLoadingAnimation.js';
import setIntervals from '../../../../src/util/intervals.js';

function structureKey(title, value) {
  const $key = document.createElement('span');
  $key.textContent = title;

  const $val = document.createElement('span');
  $val.textContent = value;

  const $div = document.createElement('div');
  $div.title = `${title}: ${value}`;
  $div.append($key, $val);
  return $div;
}

function calcPercentString(little, big) {
  if (!Number.isFinite(little) || !Number.isFinite(big) || big <= 0) {
    return '0.0%';
  }
  return `${((little / big) * 100).toFixed(1)}%`;
}

function createSection(title, items, key, totalRequests, formatter = () => '') {
  const $wrapper = document.createDocumentFragment();

  const $h4 = document.createElement('h4');
  $h4.textContent = title;
  $wrapper.append($h4);

  for (const item of items) {
    const { count } = item;
    const label = item[key];
    const details = `${formatNumber(count)} (${calcPercentString(count, totalRequests)})`;

    const $el = structureKey(label, `${details}${formatter(item)}`);
    $wrapper.append($el);
  }

  return $wrapper;
}

function leftCol(browsers, methods, totalRequests) {
  const $wrapper = document.createElement('div');

  $wrapper.append(
    createSection('Browsers', browsers, 'browser', totalRequests),
    createSection('Methods', methods, 'method', totalRequests),
  );

  return $wrapper;
}

function rightCol(operatingSystems, statusCodes, totalRequests) {
  const $wrapper = document.createElement('div');

  $wrapper.append(
    createSection('Operating Systems', operatingSystems, 'os', totalRequests),
    createSection('Status', statusCodes, 'status', totalRequests),
  );

  return $wrapper;
}

function centerCol(paths, totalRequests) {
  const $wrapper = document.createElement('div');

  $wrapper.append(
    createSection(
      'Paths',
      paths,
      'path',
      totalRequests,
      ({ averageResponseTime }) =>
        averageResponseTime > 0
          ? `, ${formatNumber(averageResponseTime)} ms`
          : '',
    ),
  );

  return $wrapper;
}

function formatTotalRequestString(t, n, f) {
  return t === n
    ? formatNumber(t)
    : `Total: ${formatNumber(t)}, Valid: ${formatNumber(n)} (${calcPercentString(n, t)}), 4xx: ${formatNumber(f)} (${calcPercentString(f, t)})`;
}

function validateRequestHistory(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('Invalid history response');
  }

  const arrays = [
    'browsers',
    'operatingSystems',
    'methods',
    'statusCodes',
    'paths',
    'counts',
    'times',
  ];

  for (const key of arrays) {
    if (!Array.isArray(data[key])) {
      throw new Error(`Invalid history field: ${key}`);
    }
  }

  const numbers = [
    'uniqueIPs',
    'averageResponseTime',
    'requestsPerHour',
    'totalRequests',
    'non4xxRequests',
    'interval',
  ];

  for (const key of numbers) {
    if (!Number.isFinite(data[key])) {
      throw new Error(`Invalid history field: ${key}`);
    }
  }

  if (!data.counts.every(Number.isFinite)) {
    throw new Error('Invalid history response: invalid counts');
  }

  if (!data.times.every(time => typeof time === 'string')) {
    throw new Error('Invalid history response: invalid times');
  }

  if (data.counts.length !== data.times.length) {
    throw new Error(
      'Invalid history response: counts and times length mismatch',
    );
  }

  return data;
}

export default class RequestLog {
  #em = new EventManager();

  #chart;
  #select;
  #refresh;
  #requestsController;
  #loader;
  #autoUpdateEnabled = false;
  #autoUpdateInterval = 60_000;

  #intervals;

  constructor({ canvas, select, loader, refresh }) {
    if (!(canvas instanceof HTMLCanvasElement)) {
      throw new TypeError('canvas must be an HTMLCanvasElement');
    }

    if (!(select instanceof HTMLSelectElement)) {
      throw new TypeError('select must be an HTMLSelectElement');
    }

    if (!(loader instanceof HTMLElement)) {
      throw new TypeError('loader must be an HTMLElement');
    }

    if (!(refresh instanceof HTMLButtonElement)) {
      throw new TypeError('refresh must be an HTMLButtonElement');
    }

    this.#chart = new RequestsChart(canvas);
    this.#select = select;
    this.#refresh = refresh;
    this.#loader = loader;
    insertLoadingAnimation(this.#loader);
    const listeners = [
      {
        el: select,
        type: EventManager.types.change,
        fn: (ev) => this.#selectorChanged(ev),
      }, {
        el: refresh,
        type: EventManager.types.click,
        fn: () => this.refresh()
      }
    ];

    for (const { el, type, fn } of listeners) {
      if (this.#em.add(el, type, fn) < 0)
        throw new Error(
          `Failed adding ${type} listener for: ${el.id || el.className}`,
        );
    }

    this.#setIntervals();

    this.#init();
  }

  get autoupdate() {
    return this.#autoUpdateEnabled;
  }

  set autoupdate(state) {
    this.#autoUpdateEnabled = Boolean(state);
  }

  get interval() {
    return this.#autoUpdateInterval;
  }

  set interval(timer) {
    if (!Number.isFinite(timer) || timer <= 0) {
      throw new RangeError('interval must be a positive number');
    }
    this.#autoUpdateInterval = timer;
    this.#setIntervals();
  }

  async refresh() {
    await this.#selectorChanged({
      target: { 
        value: this.#select.value
      }
    });
  }

  #setIntervals() {
    if (this.#intervals) {
      this.#intervals.clearAll();
      this.#intervals = null;
    }
    this.#intervals = setIntervals([
      {
        fn: async () => {
          if (!this.#autoUpdateEnabled || this.#requestsController) return;
          await this.refresh();
        },
        timer: this.#autoUpdateInterval
      }
    ]);
  }

  async #init() {
    try {
      const data = validateRequestHistory(window.requests);
      await this.#displayRequestHistory(data);
    } catch (error) {
      console.error('Failed to load initial request history:', error);
    } finally {
      this.#loader.hidden = true;
    }
  }

  async #displayRequestHistory({
    uniqueIPs,
    averageResponseTime,
    requestsPerHour,
    counts,
    times,
    totalRequests,
    non4xxRequests,
    browsers,
    operatingSystems,
    methods,
    statusCodes,
    paths,
    interval,
  }) {
    const fourxx = totalRequests - non4xxRequests;

    this.#reset();

    await updateTexts([
      {
        el: '#reqTotal',
        str: formatTotalRequestString(totalRequests, non4xxRequests, fourxx),
      },
      {
        el: '#ave',
        str: formatNumber(requestsPerHour),
      },
      {
        el: '#ips',
        str: formatNumber(uniqueIPs),
      },
      {
        el: '#ART',
        str: `${formatNumber(averageResponseTime)} ms`,
      },
    ]);

    const $wrapper = document.createElement('div');
    $wrapper.classList.add('stats');
    $wrapper.append(
      leftCol(browsers, methods, totalRequests),
      centerCol(paths, totalRequests),
      rightCol(operatingSystems, statusCodes, totalRequests),
    );

    this.#chart.update(times, counts, interval);
    qs('#analytics').append($wrapper);
    this.#refresh.title = `last updated: ${new Date().toLocaleString()}`;
  }

  async #selectorChanged({ target }) {
    this.#requestsController?.abort();
    const controller = new AbortController();
    this.#requestsController = controller;
    this.#loader.hidden = false;
    this.#refresh.disabled = true;
    try {
      const res = await fetch(`/requests/${encodeURIComponent(target.value)}`, {
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`API request failed: ${res.status}`);
      const data = validateRequestHistory(await res.json());
      await this.#displayRequestHistory(data);
    } catch (error) {
      if (error.name === 'AbortError') return;
      console.error(error);
      new Toast(`Selection failed!!`);
    } finally {
      if (this.#requestsController === controller) {
        this.#loader.hidden = true;
        this.#refresh.disabled = false;
        this.#requestsController = null;
      }
    }
  }

  #reset() {
    qsAll('.stats').forEach((el) => el.remove());
  }

  destroy() {
    this.#requestsController?.abort();
    this.#requestsController = null;
    if (this.#intervals) this.#intervals.clearAll();
    this.#em.removeAll();
    this.#chart.destroy();
    this.#chart = null;
  }
}
