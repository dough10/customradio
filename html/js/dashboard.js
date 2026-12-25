import EventManager from './CustomRadioApp/EventManager/EventManager.js';

import CollapsingHeader from './CustomRadioApp/UIManager/CollapsingHeader/CollapsingHeader.js';
import UpdateUIManager from './CustomRadioApp/utils/UpdateUIManager.js';
import FrontendLog from './CustomRadioApp/utils/FrondEndLog.js';
import RequestLog from './CustomRadioApp/utils/RequestLog.js';
import UserMenu from './CustomRadioApp/UIManager/menu/UserMenu.js';

import { qs } from './CustomRadioApp/utils/querySelectors.js';

const UPDATE_UI_TIMEOUT = 2_000;
const MAX_HISTORY = 500;
const DEFAULT_LOG_LEVEL = 1;
const MAX_LOG_LINES = 1000;

const em = new EventManager();

let initialized = false;
const instances = {
  header: null,
  userMenu: null,
  updateUI: null,
  logz: null,
  requestLog: null,
};

const globals = [
  {
    name: 'filterStatus',
    fn: (s) => instances.logz.filterStatus(s),
  }, {
    name: 'showHistory',
    fn: () => console.log(instances.updateUI.history),
  }, {
    name: 'autoupdate',
    fn: (state, interval = 60_000) => {
      instances.requestLog.autoupdate = state;
      instances.requestLog.interval = interval;
      return instances.requestLog.autoupdate;
    },
  },
];

function loaded() {
  if (initialized) return;
  try {
    document.title = `Dashboard ${location.host}`;
  
    instances.header = new CollapsingHeader({
      header: qs('body>header'),
      main: qs('main'),
      login: qs('#login'),
    });
  
    instances.userMenu = new UserMenu({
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
  
    instances.updateUI = new UpdateUIManager({
      updateCard: qs('#updates'),
      progBar: qs('#progress>.bar'),
      stopButton: qs('#stop'),
      uiTimeout: UPDATE_UI_TIMEOUT,
      maxHistory: MAX_HISTORY,
    });
  
    instances.logz = new FrontendLog({
      container: qs('#log'),
      level: DEFAULT_LOG_LEVEL,
      syncButton: qs('#sync'),
      levelSelector: qs('#level'),
      maxLines: MAX_LOG_LINES,
    });
  
    instances.requestLog = new RequestLog({
      canvas: qs('#requests'),
      select: qs('#hours'),
      loader: qs('#analytics>.loader'),
      refresh: qs('#refresh'),
    });

    globals.forEach(({ name, fn }) => window[name] = fn);

    initialized = true;
  } catch(err) {
    dispose();
    throw new Error('Dashboard initialization failed', {
      cause: err
    });
  }
}

function dispose() {
  for (const { name } of globals) {
    delete window[name];
  }

  for (const [name, instance] of Object.entries(instances)) {
    try {
      instance?.destroy();
      console.log(`${name} destroyed`);
    } catch (err) {
      console.error(`Dashboard cleanup failed (${name}):`, err);
    } finally {
      instances[name] = null;
    }
  }

  initialized = false;
}

const listeners = [
  {
    type: 'pageshow', 
    fn: loaded,
  }, {
    type: 'pagehide',
    fn: dispose
  }
];

for (const { type, fn } of listeners) {
  if (em.add(window, type, fn) < 0) {
    em.removeAll();
    throw new Error(`Failed registering window event: ${type}`);
  }
}
