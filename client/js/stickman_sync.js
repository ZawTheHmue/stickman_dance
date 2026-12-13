
/* =========================================
   STICKMAN DANCE - SYNC SYSTEM
   File: client/js/stickman-sync.js
   ========================================= */

(() => {
  'use strict';

  const SETTINGS_KEY = 'stickman_settings_v1';
  const EVENT_KEY = 'stickman_event_v1';
  const CHANNEL_NAME = 'stickman_events_v1';

  const EVENT_ENDPOINT = '/api/stickman/events';
  const SETTINGS_ENDPOINT = '/api/stickman/settings';

  let channel = null;
  let polling = false;
  let pollTimer = null;
  let lastEventId = '';
  let lastSettingsJSON = '';
  let stopped = false;

  const isDisplay = () =>
    !!document.getElementById('liveCanvas');

  const isSetting = () =>
    !isDisplay();

  // =======================================
  // 1. BROADCAST CHANNEL
  // =======================================

  try {
    channel = new BroadcastChannel(CHANNEL_NAME);

    channel.onmessage = event => {
      receiveMessage(event.data, 'broadcast');
    };
  } catch (error) {
    channel = null;
  }

  function broadcast(message) {
    if (!channel) return;

    try {
      channel.postMessage(message);
    } catch (error) {
      console.warn('Broadcast failed:', error);
    }
  }

  // =======================================
  // 2. LOCAL STORAGE
  // =======================================

  function saveLocalSettings(settings) {
    try {
      const json = JSON.stringify(settings);
      localStorage.setItem(SETTINGS_KEY, json);
      lastSettingsJSON = json;
      return true;
    } catch (error) {
      console.error('Cannot save settings:', error);
      return false;
    }
  }

  function loadLocalSettings() {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      if (!raw) return null;

      return JSON.parse(raw);
    } catch (error) {
      console.error('Cannot load settings:', error);
      return null;
    }
  }

  function sendLocalEvent(eventData) {
    try {
      localStorage.setItem(
        EVENT_KEY,
        JSON.stringify({
          ...eventData,
          _syncTime: Date.now(),
          _syncId: createId()
        })
      );
    } catch (error) {
      console.warn('Local event failed:', error);
    }
  }

  function createId() {
    return Date.now().toString(36) +
      Math.random().toString(36).slice(2, 9);
  }

  // =======================================
  // 3. RECEIVE MESSAGES
  // =======================================

  function receiveMessage(message, source) {
    if (!message || typeof message !== 'object') return;

    if (message.type === 'stickman-config') {
      applySettings(message.config, source);
      return;
    }

    if (message.type === 'stickman-config-update') {
      if (isSetting()) {
        updateSettingPage(message.config);
      }
      return;
    }

    if (message.type === 'stickman-event') {
      dispatchEventToGame(message.event || message.data || message);
      return;
    }

    if (message.type === 'stickman-test-event') {
      dispatchEventToGame(message.event);
    }
  }

  function dispatchEventToGame(eventData) {
    if (!isDisplay() || !eventData) return;

    window.dispatchEvent(
      new CustomEvent('stickman-event', {
        detail: eventData
      })
    );
  }

  // =======================================
  // 4. APPLY SETTINGS
  // =======================================

  function applySettings(settings, source) {
    if (!settings || typeof settings !== 'object') return;

    window.currentStickmanConfig = settings;

    if (isDisplay()) {
      if (typeof window.renderOverlays === 'function') {
        window.renderOverlays();
      }

      window.dispatchEvent(
        new CustomEvent('stickman-settings-updated', {
          detail: settings
        })
      );
    }

    if (source !== 'storage') {
      saveLocalSettings(settings);
    }
  }

  // =======================================
  // 5. SEND SETTINGS
  // =======================================

  function publishSettings(settings) {
    if (!settings || typeof settings !== 'object') return;

    saveLocalSettings(settings);

    const message = {
      type: 'stickman-config',
      config: settings,
      timestamp: Date.now()
    };

    broadcast(message);

    if (window.opener) {
      try {
        window.opener.postMessage(message, '*');
      } catch (error) {
        console.warn('Window message failed:', error);
      }
    }

    if (window.parent && window.parent !== window) {
      try {
        window.parent.postMessage(message, '*');
      } catch (error) {
        console.warn('Parent message failed:', error);
      }
    }
  }

  // =======================================
  // 6. SERVER SETTINGS
  // =======================================

  async function loadServerSettings() {
    try {
      const response = await fetch(SETTINGS_ENDPOINT, {
        method: 'GET',
        cache: 'no-store'
      });

      if (!response.ok) return null;

      const result = await response.json();
      const settings = result.settings || result;

      if (settings && typeof settings === 'object') {
        applySettings(settings, 'server');
        return settings;
      }
    } catch (error) {
      console.warn('Server settings unavailable:', error);
    }

    return null;
  }

  async function saveServerSettings(settings) {
    try {
      const response = await fetch(SETTINGS_ENDPOINT, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          settings
        })
      });

      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }

      return true;
    } catch (error) {
      console.warn('Server settings save failed:', error);
      return false;
    }
  }

  // =======================================
  // 7. SERVER EVENT POLLING
  // =======================================

  async function pollServerEvents() {
    if (polling || stopped || !isDisplay()) return;

    polling = true;

    try {
      const response = await fetch(EVENT_ENDPOINT, {
        method: 'GET',
        cache: 'no-store'
      });

      if (response.ok) {
        const payload = await response.json();

        const events = Array.isArray(payload)
          ? payload
          : Array.isArray(payload.events)
            ? payload.events
            : [];

        for (const eventData of events) {
          if (!eventData) continue;

          const eventId =
            eventData.eventId ||
            eventData.id ||
            eventData._syncId ||
            '';

          if (eventId && eventId === lastEventId) {
            continue;
          }

          if (eventId) lastEventId = eventId;

          dispatchEventToGame(eventData);
        }
      }
    } catch (error) {
      console.warn('Event polling failed:', error);
    } finally {
      polling = false;

      if (!stopped) {
        pollTimer = setTimeout(pollServerEvents, 1200);
      }
    }
  }

  // =======================================
  // 8. RECEIVE STORAGE CHANGES
  // =======================================

  window.addEventListener('storage', event => {
    if (event.key === SETTINGS_KEY && event.newValue) {
      try {
        const settings = JSON.parse(event.newValue);
        applySettings(settings, 'storage');
      } catch (error) {
        console.warn('Invalid settings update:', error);
      }
    }

    if (event.key === EVENT_KEY && event.newValue) {
      try {
        const data = JSON.parse(event.newValue);

        if (data._syncId === lastEventId) return;

        lastEventId = data._syncId || '';
        dispatchEventToGame(data);
      } catch (error) {
        console.warn('Invalid event data:', error);
      }
    }
  });

  // =======================================
  // 9. RECEIVE WINDOW MESSAGES
  // =======================================

  window.addEventListener('message', event => {
    receiveMessage(event.data, 'window');
  });

  // =======================================
  // 10. SETTING PAGE HELPERS
  // =======================================

  function updateSettingPage(settings) {
    if (!settings) return;

    window.currentStickmanConfig = settings;

    window.dispatchEvent(
      new CustomEvent('stickman-settings-updated', {
        detail: settings
      })
    );
  }

  // =======================================
  // 11. TEST EVENT HELPERS
  // =======================================

  function sendTestEvent(eventData) {
    if (!eventData) return;

    const event = {
      ...eventData,
      _syncId: createId(),
      _syncTime: Date.now()
    };

    broadcast({
      type: 'stickman-event',
      event
    });

    sendLocalEvent(event);

    if (isDisplay()) {
      dispatchEventToGame(event);
    }

    return event;
  }

  // =======================================
  // 12. INITIALIZE
  // =======================================

  async function initialize() {
    const localSettings = loadLocalSettings();

    if (localSettings) {
      applySettings(localSettings, 'local');
    }

    if (isDisplay()) {
      const serverSettings = await loadServerSettings();

      if (!serverSettings && !localSettings) {
        console.warn('No saved Stickman settings found.');
      }

      if (!stopped) {
        pollServerEvents();
      }

      if (window.opener) {
        try {
          window.opener.postMessage(
            { type: 'stickman-ready' },
            '*'
          );
        } catch (error) {}
      }
    }
  }

  function stop() {
    stopped = true;

    if (pollTimer) {
      clearTimeout(pollTimer);
      pollTimer = null;
    }

    if (channel) {
      channel.close();
      channel = null;
    }
  }

  // =======================================
  // 13. PUBLIC API
  // =======================================

  window.StickmanSync = {
    publishSettings,
    loadLocalSettings,
    saveLocalSettings,
    loadServerSettings,
    saveServerSettings,
    sendTestEvent,
    dispatchEventToGame,
    broadcast,
    stop
  };

  // =======================================
  // START
  // =======================================

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialize, {
      once: true
    });
  } else {
    initialize();
  }

  window.addEventListener('beforeunload', stop);

})();

