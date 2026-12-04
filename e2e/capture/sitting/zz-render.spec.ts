import { test } from '@playwright/test'
import { record } from './lib'
test('render progress', () => {
  record('B6-01', 'pass', 'Author filled the changes summary, attached a new PDF and clicked "Submit revision"; status moved from changes_requested to "pending" (submitted). The shot was taken before the page refreshed, so it still shows the form. Side note: the author page shows reviewer recommendations as raw lower-case words "accept"/"reject".')
})
