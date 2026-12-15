/*
 * This file is part of the "Timesheet Sum" plugin for Kimai.
 *
 * Shows the total duration of the checked rows in the timesheet tables.
 * Durations are loaded from the plugin endpoint (respecting permissions) and
 * formatted with Kimai's own duration formatter (user preferences apply).
 */
(function () {
    'use strict';

    const config = window.TimesheetSumConfig || {};
    if (!config.url) {
        return;
    }

    /** @type {Map<string, number>} durations of finished records, they don't change */
    const cache = new Map();
    /** @type {Map<string, {seconds: number, at: number}>} running records: elapsed seconds at the time of fetching */
    const running = new Map();
    /** how often the total is refreshed while a running record is selected */
    const TICK_MS = 5000;
    /** @type {WeakMap<Element, number>} request sequence per card, to drop stale responses */
    const sequences = new WeakMap();

    function formatSeconds(seconds) {
        try {
            if (window.kimai) {
                return window.kimai.getPlugin('date').formatSeconds(seconds);
            }
        } catch (e) {
            // fall through to the simple formatter
        }
        const hours = Math.floor(seconds / 3600);
        const minutes = Math.floor((seconds % 3600) / 60);
        return hours + ':' + String(minutes).padStart(2, '0');
    }

    function getBadge(card) {
        let badge = card.querySelector('.timesheet-sum');
        if (badge !== null) {
            return badge;
        }
        const footer = card.querySelector('.card-footer');
        if (footer === null) {
            return null;
        }
        badge = document.createElement('div');
        badge.className = 'timesheet-sum text-nowrap me-3';
        badge.title = config.title || '';
        badge.style.display = 'none';
        badge.innerHTML = '<span class="timesheet-sum-label text-body-secondary me-1"></span><strong class="timesheet-sum-value"></strong>';
        footer.insertBefore(badge, footer.firstChild);
        return badge;
    }

    function render(badge, count, text) {
        badge.querySelector('.timesheet-sum-label').textContent = (config.label || 'Selected (%count%):').replace('%count%', count);
        badge.querySelector('.timesheet-sum-value').textContent = text;
        badge.style.display = '';
    }

    function getSelectedIds(card) {
        return Array.from(card.querySelectorAll('input.multi_update_single:checked'), box => box.value);
    }

    /** running records keep counting up locally, based on the server-side elapsed time */
    function durationOf(id, now) {
        const live = running.get(id);
        if (live !== undefined) {
            return live.seconds + Math.max(0, Math.floor((now - live.at) / 1000));
        }
        return cache.get(id) || 0;
    }

    function renderTotal(badge, ids) {
        const now = Date.now();
        const total = ids.reduce((acc, id) => acc + durationOf(id, now), 0);
        render(badge, ids.length, formatSeconds(total));
    }

    async function updateCard(card) {
        const ids = getSelectedIds(card);
        const badge = getBadge(card);
        if (badge === null) {
            return;
        }

        const sequence = (sequences.get(card) || 0) + 1;
        sequences.set(card, sequence);

        if (ids.length === 0) {
            badge.style.display = 'none';
            return;
        }

        // running records are always re-fetched: they might have been stopped in the meantime
        const missing = ids.filter(id => !cache.has(id));
        if (missing.length === 0) {
            renderTotal(badge, ids);
            return;
        }

        render(badge, ids.length, '…');

        let data;
        try {
            const response = await fetch(config.url + '?ids=' + encodeURIComponent(missing.join(',')), {
                credentials: 'same-origin',
                headers: {'Accept': 'application/json', 'X-Requested-With': 'XMLHttpRequest'},
            });
            if (!response.ok) {
                throw new Error('HTTP ' + response.status);
            }
            data = await response.json();
        } catch (e) {
            if (sequences.get(card) === sequence) {
                render(badge, ids.length, '?');
            }
            console.error('[TimesheetSum] could not load durations', e);
            return;
        }

        const now = Date.now();
        const runningIds = new Set((data.running || []).map(String));
        for (const [id, seconds] of Object.entries(data.durations || {})) {
            if (runningIds.has(id)) {
                running.set(id, {seconds: seconds, at: now});
            } else {
                running.delete(id);
                cache.set(id, seconds);
            }
        }

        // a newer selection change already took over
        if (sequences.get(card) !== sequence) {
            return;
        }

        renderTotal(badge, ids);
    }

    function updateAll() {
        for (const card of document.querySelectorAll('div.card.data_table')) {
            if (card.querySelector('input.multi_update_single') !== null) {
                updateCard(card);
            }
        }
    }

    // Kimai's batch-update handler stops propagation on div.page-body, so listen in
    // the capture phase and run after it (it toggles the row checkboxes for "select all").
    document.addEventListener('change', (event) => {
        if (event.target instanceof Element && event.target.matches('.multi_update_single, .multi_update_all')) {
            setTimeout(updateAll, 0);
        }
    }, true);

    // keep the total of selected running records up to date, without new requests
    setInterval(() => {
        for (const badge of document.querySelectorAll('.timesheet-sum')) {
            if (badge.style.display === 'none') {
                continue;
            }
            const card = badge.closest('div.card.data_table');
            const ids = card === null ? [] : getSelectedIds(card);
            if (ids.some(id => running.has(id)) && ids.every(id => cache.has(id) || running.has(id))) {
                renderTotal(badge, ids);
            }
        }
    }, TICK_MS);

    // Browsers may restore checkbox states on back-navigation / reload.
    window.addEventListener('pageshow', () => setTimeout(updateAll, 0));
})();
