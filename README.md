# Timesheet Sum – Kimai plugin

Shows the total duration of the selected (batch-checkbox) entries in the
timesheet tables: **My times** (`/timesheet`) and **All times** (`/team/timesheet`).
The total appears in the table footer, next to the batch Edit/Delete buttons,
and uses your duration format from your Kimai user preferences.

## Installation

```bash
cd /path/to/kimai/var/plugins
git clone <this repo> TimesheetSumBundle   # directory name must be exactly TimesheetSumBundle
cd /path/to/kimai
bin/console kimai:reload --env=prod
```

Docker: mount this directory at `/opt/kimai/var/plugins/TimesheetSumBundle` and clear the cache
(`bin/console cache:clear`). `bin/console kimai:plugins` should list "Timesheet Sum".

## How it works

- `EventSubscriber/ThemeEventSubscriber.php` adds an inline script (`Resources/js/timesheet-sum.js`)
  to the timesheet listing pages via Kimai's `ThemeEvent::JAVASCRIPT`.
- When checkboxes change, the script requests the durations of the selected IDs from
  `GET /{_locale}/timesheet-sum/durations?ids=1,2,3` (`Controller/TimesheetSumController.php`).
  Only records the user may `view` are counted. Finished records are cached client-side.
- Running records (timer still active) are included with the time elapsed so far, and the
  total keeps counting up every few seconds while one is selected.
- No `assets:install` step and no database changes are needed.
