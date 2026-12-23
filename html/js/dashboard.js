const UPDATE_UI_TIMEOUT = 2_000;
const MAX_HISTORY = 500;
const DEFAULT_LOG_LEVEL = 1;
const MAX_LOG_LINES = 1000;

import EventManager from './CustomRadioApp/EventManager/EventManager.js';

import CollapsingHeader from './CustomRadioApp/UIManager/CollapsingHeader/CollapsingHeader.js';
import UpdateUIManager from './CustomRadioApp/utils/UpdateUIManager.js';
import FrontendLog from './CustomRadioApp/utils/FrondEndLog.js';
import RequestLog from './CustomRadioApp/utils/RequestLog.js';
import UserMenu from './CustomRadioApp/UIManager/menu/UserMenu.js';

import { qs } from './CustomRadioApp/utils/querySelectors.js';

const em = new EventManager();

let header;
let logz;
let updateUI;
let requestLog;
let userMenu;

function loaded() {
  document.title = `Dashboard ${location.host}`;

  header = new CollapsingHeader({
    header: qs('body>header'),
    main: qs('main'),
    login: qs('#login'),
  });

  userMenu = new UserMenu({
    userMenu: qs('nav'),
    userMenuButton: qs('#login'),
    loginButton: qs('nav>button[title="login"]'),
    logoutButton: qs('nav>button[title="logout"]'),
    signupButton: qs('nav>button[title="signup"]'),
    addAlertButton: qs('nav>button[title="alert"]'),
    dupButton: qs('nav>button[title="duplicates"]'),
    updateButton: qs('nav>button[title="update"]'),
    scrapeButton: qs('nav>button[title="scrape"]'),
    shareButton: qs('nav>button[title="share"]'),
    dashboardButton: qs('nav>button[title="dashboard"]'),
    userAvatar: qs('nav>header>.avatar-wrapper'),
    firstname: qs('nav>header>.firstname'),
    lastname: qs('nav>header>.lastname'),
    shareInput: qs('#linkshare-input'),
  });

  updateUI = new UpdateUIManager({
    updateCard: qs('#updates'),
    progBar: qs('#progress>.bar'),
    stopButton: qs('#stop'),
    uiTimeout: UPDATE_UI_TIMEOUT,
    maxHistory: MAX_HISTORY,
  });

  logz = new FrontendLog({
    container: qs('#log'),
    level: DEFAULT_LOG_LEVEL,
    syncButton: qs('#sync'),
    levelSelector: qs('#level'),
    maxLines: MAX_LOG_LINES,
  });

  requestLog = new RequestLog({
    canvas: qs('#requests'),
    select: qs('#hours'),
    loader: qs('#analytics>.loader'),
    refresh: qs('#refresh'),
  });
}

function dispose() {
  em.removeAll();
  [
    header, 
    userMenu, 
    updateUI, 
    logz, 
    requestLog
  ].forEach((instance) => instance.destroy());
}

[
  {
    type: 'load', 
    fn: loaded,
  }, {
    type: 'pagehide',
    fn: dispose
  }
].forEach(({type, fn}) => em.add(window, type, fn, { 
  once: true
}));

[
  {
    name: 'filterStatus',
    fn: (s) => logz.filterStatus(s)
  }, {
    name: 'showHistory',
    fn: () => console.log(updateUI.history)
  }, {
    name: 'autoupdate',
    fn: (state, interval = 60_000) => {
      requestLog.autoupdate = state;
      requestLog.interval = interval;
      return requestLog.autoupdate;
    }
  }
].forEach(({name, fn}) => window[name] = fn);
