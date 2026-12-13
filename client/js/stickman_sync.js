JavaScript

(() => {
  'use strict';

  const SETTINGS_KEY = 'stickman_settings_v1';
  const EVENT_KEY = 'stickman_event_v1';
  const CHANNEL_NAME = 'stickman_events_v1';

  const EVENTS_URL = '/api/stickman/events';
  const SETTINGS_URL = '/api/stickman/settings';

  const POLL_INTERVAL = 1200;
  const SEEN_LIMIT = 1000;

  let channel = null;
  let pollTimer = null;
  let polling = false;
  let stopped = false;
  let lastEventId = '';
  let currentConfig = null;

  const seenEvents = new Set();
  const seenOrder = [];

  function clone(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function safeParse(value, fallback = null) {
    try {
      return JSON.parse(value);
    } catch (_) {
      return fallback;
    }
  }

  function getStoredSettings() {
    return safeParse(
      localStorage.getItem(SETTINGS_KEY) || '{}',
      {}
    );
  }

  function rememberEvent(id) {
    if (!id) return true;

    const key = String(id);

    if (seenEvents.has(key)) return false;

    seenEvents.add(key);
    seenOrder.push(key);

    if (seenOrder.length > SEEN_LIMIT) {
      const old = seenOrder.shift();
      seenEvents.delete(old);
    }

    return true;
  }

  function unwrapEvent(raw) {
    if (!raw || typeof raw !== 'object') return null;

    let data = raw;

    // Server queue format:
    // { id, source, receivedAt, event: {...} }
    if (data.event && typeof data.event === 'object') {
      data = {
        ...data.event,
        serverEventId: data.id || data.serverEventId
      };
    }

    // Some APIs return { data: {...} }
    if (
      data.data &&
      typeof data.data === 'object' &&
      !data.type
    ) {
      data = data.data;
    }

    return data;
  }

  function dispatchToGame(raw) {
    const data = unwrapEvent(raw);
    if (!data) return;

    const id =
      data.eventId ||
      data.serverEventId ||
      data.id;

    if (!rememberEvent(id)) return;

    window.dispatchEvent(
      new CustomEvent('stickman-event', {
        detail: data
      })
    );
  }

  function saveLocalSettings(settings) {
    try {
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify(settings)
      );
      return true;
    } catch (error) {
      console.error('Stickman local settings error:', error);
      return false;
    }
  }

  function applySettings(settings) {
    if (!settings || typeof settings !== 'object') return;

    currentConfig = clone(settings);
    window.currentStickmanConfig = currentConfig;

    if (typeof window.renderOverlays === 'function') {
      window.renderOverlays();
    }

    window.dispatchEvent(
      new CustomEvent('stickman-settings-updated', {
        detail: currentConfig
      })
    );
  }

  async function loadServerSettings() {
    try {
      const response = await fetch(SETTINGS_URL, {
        method: 'GET',
        cache: 'no-store'
      });

      if (!response.ok) return null;

      const result = await response.json();

      const settings =
        result.settings ||
        result.data ||
        result;

      if (
        settings &&
        typeof settings === 'object' &&
        !Array.isArray(settings)
      ) {
        saveLocalSettings(settings);
        applySettings(settings);
        return settings;
      }
    } catch (error) {
      console.warn('Stickman settings server unavailable:', error);
    }

    return null;
  }

  async function saveServerSettings(settings) {
    try {
      const response = await fetch(SETTINGS_URL, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json'
        },

        // Server REST API expects the settings object directly.
        body: JSON.stringify(settings)
      });

      if (!response.ok) {
        throw new Error('HTTP ' + response.status);
      }

      return true;
    } catch (error) {
      console.warn('Stickman server save failed:', error);
      return false;
    }
  }

  async function publishSettings(settings) {
    if (!settings || typeof settings !== 'object') {
      return false;
    }

    const config = clone(settings);

    const localSaved = saveLocalSettings(config);

    applySettings(config);

    try {
      if (channel) {
        channel.postMessage({
          type: 'stickman-config',
          config
        });
      }
    } catch (_) {}

    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage({
          type: 'stickman-config',
          config
        }, '*');
      }
    } catch (_) {}

    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          type: 'stickman-config',
          config
        }, '*');
      }
    } catch (_) {}

    const serverSaved = await saveServerSettings(config);

    window.dispatchEvent(
      new CustomEvent('stickman-settings-save-result', {
        detail: {
          localSaved,
          serverSaved
        }
      })
    );

    return localSaved;
  }

  function receiveMessage(message) {
    if (!message || typeof message !== 'object') return;

    if (
      message.type === 'stickman-config' &&
      message.config
    ) {
      saveLocalSettings(message.config);
      applySettings(message.config);
      return;
    }

    if (
      message.type === 'stickman-config-update' &&
      message.config
    ) {
      saveLocalSettings(message.config);
      applySettings(message.config);

      saveServerSettings(message.config);
      return;
    }

    if (
      message.type === 'stickman-event' &&
      message.event
    ) {
      dispatchToGame(message.event);
      return;
    }

    if (
      message.type === 'stickman-test-event' &&
      message.event
    ) {
      dispatchToGame(message.event);
    }
  }

  function sendEvent(eventData) {
    if (!eventData || typeof eventData !== 'object') {
      return false;
    }

    const data = {
      ...eventData,
      eventId:
        eventData.eventId ||
        'local_' + Date.now() + '_' +
        Math.random().toString(36).slice(2, 9)
    };

    // Dispatch once in the current Display page.
    dispatchToGame(data);

    try {
      if (channel) {
        channel.postMessage(data);
      }
    } catch (_) {}

    try {
      localStorage.setItem(
        EVENT_KEY,
        JSON.stringify(data)
      );
    } catch (_) {}

    return true;
  }

  function sendTestEvent(type, userId, nickname, extra = {}) {
    return sendEvent({
      type,
      userId,
      uniqueId: userId,
      nickname,
      ...extra
    });
  }

  async function pollServerEvents() {
    if (stopped || polling) return;

    polling = true;

    try {
      const url = new URL(EVENTS_URL, location.href);

      if (lastEventId) {
        url.searchParams.set('after', lastEventId);
      }

      const response = await fetch(url.toString(), {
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

        for (const item of events) {
          const data = unwrapEvent(item);

          if (!data) continue;

          const serverId =
            item.id ||
            data.serverEventId ||
            data.eventId;

          if (serverId) {
            lastEventId = String(serverId);
          }

          dispatchToGame(data);
        }
      }
    } catch (error) {
      // Network errors are retried on the next polling cycle.
    } finally {
      polling = false;

      if (!stopped) {
        pollTimer = setTimeout(
          pollServerEvents,
          POLL_INTERVAL
        );
      }
    }
  }

  function initialize() {
    stopped = false;

    currentConfig = getStoredSettings();
    window.currentStickmanConfig = currentConfig;

    try {
      if ('BroadcastChannel' in window) {
        channel = new BroadcastChannel(CHANNEL_NAME);
        channel.onmessage = event => {
          receiveMessage(event.data);
        };
      }
    } catch (error) {
      channel = null;
    }

    window.addEventListener('message', event => {
      receiveMessage(event.data);
    });

    window.addEventListener('storage', event => {
      if (
        event.key === SETTINGS_KEY &&
        event.newValue
      ) {
        const settings = safeParse(event.newValue);

        if (settings) {
          applySettings(settings);
        }
      }

      if (
        event.key === EVENT_KEY &&
        event.newValue
      ) {
        const data = safeParse(event.newValue);

        if (data) {
          dispatchToGame(data);
        }
      }
    });

    // Display page loads shared server settings.
    if (
      location.protocol === 'http:' ||
      location.protocol === 'https:'
    ) {
      loadServerSettings();
      pollServerEvents();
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

  window.StickmanSync = {
    initialize,
    stop,
    publishSettings,
    loadServerSettings,
    saveServerSettings,
    sendEvent,
    sendTestEvent,
    applySettings,
    getSettings: () => currentConfig
      ? clone(currentConfig)
      : getStoredSettings()
  };

  initialize();
})();
