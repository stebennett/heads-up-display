# Todoist widget

Shows your top four Todoist tasks, how many there are in all, and how many are late. It asks
Todoist every minute, so a task you complete or add shows within about a minute.

"Top" means the tasks in the `Now` section of the `Work` project, plus anything marked p1 elsewhere,
leaving out tasks assigned to other people. To change that, edit the filter (`TOP_TASKS`) in
`main.js`. They are ordered by priority, then by earliest due date (or deadline, if there is no due
date). The bar beside each task is its priority: red p1, amber p2, blue p3, grey p4. Late dates are
red. Commitment and decision references at the start of a title (`CMT-0123:`, `DEC-0004`) are left
out.

## Setting up the token

1. In Todoist, open **Settings > Integrations > Developer** and copy your API token.
2. Click the heads-up icon in the macOS menu bar, choose **Todoist > Set API token...**, paste the
   token and choose **Save**.

The widget updates straight away. The same menu changes or removes the token.

## Privacy

The token gives full access to your Todoist account. It is stored encrypted, with a key that macOS
holds in the Keychain. `main.js` runs unsandboxed, like every data provider. It only reads tasks,
never changes them, and sends the token only to `api.todoist.com`. The page receives titles,
priorities and dates, not descriptions.

If Todoist cannot be reached the widget says so and keeps showing the last tasks it had.
