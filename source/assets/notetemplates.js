/*
  notetemplates.js - the note templates in the note editor's Templates menu.

  To change a template, or add one, edit this file. Each template has:
    name  - what the menu shows
    tip   - the text that shows when you hover over it in the menu
    text  - the template itself, written in Textile, one line per string

  Templates are written in Textile even when the editor is set to Markdown:
  the editor converts them. In a checklist line, use the characters
  "* ☐ " for a box to tick and "* ☑ " for a box that starts ticked.
  Text in [square brackets] is a field to fill in. Keep template text to ticket
  content only: how-to help goes in the tip, never in the text, because people
  paste the note straight into Redmine. A line that reads
  {{server checklist}} becomes the Server1 checklist from PSServerChecklist.

  PSServerChecklist (at the bottom) is the checklist that the "+ Server checklist"
  button adds, once per server: server1 the first time, then server2, and so on.
*/
window.PSNoteTemplates = [
  {
    name: 'Change note',
    tip: 'Records a change: summary, actions taken, results per server, command output and follow-up. Replace each [field] with your details.',
    text: [
      'h3. Summary',
      '',
      '[Change summary]',
      '',
      'h3. Actions taken',
      '',
      '* ☑ [Action, including the command or setting used]',
      '* ☐ [Action]',
      '',
      'h3. Results',
      '',
      '|_. Server |_. Result |_. Evidence |',
      '| Server1 | Completed | Screenshot attached |',
      '| Server2 | Completed | Command output below |',
      '',
      'h3. Command output',
      '',
      '<pre>',
      '[Command output]',
      '</pre>',
      '',
      'h3. Follow-up',
      '',
      '[Remaining actions and owner]'
    ]
  },
  {
    name: 'Troubleshooting: working note',
    tip: 'A progress update on an open problem: the reported issue, diagnostics performed, findings so far and next steps. Use Fill in to change Server1 to the host name.',
    text: [
      'h3. Status: Investigating',
      '',
      '*Reported issue:* [Description, source and time reported]',
      '*Affected systems:* Server1',
      '',
      'h3. Diagnostics performed',
      '',
      '* ☑ Verified service status',
      '* ☑ Reviewed System and Application event logs',
      '* ☐ Reviewed IIS logs',
      '* ☐ Verified the certificate on the HTTPS binding',
      '',
      'h3. Findings',
      '',
      '[Findings, including exact error messages]',
      '',
      '<pre>',
      '[Command output]',
      '</pre>',
      '',
      'h3. Next steps',
      '',
      '# [Next action]',
      '# [Pending dependency or owner]'
    ]
  },
  {
    name: 'Troubleshooting: closing note',
    tip: 'Closes out a problem: issue, root cause, resolution, verification, evidence and preventive action.',
    text: [
      'h3. Resolution',
      '',
      '*Issue:* [Issue as reported]',
      '*Root cause:* [Root cause]',
      '*Resolution:* [Change made, systems affected, and the command or setting used]',
      '',
      'h3. Verification',
      '',
      '* ☑ Service confirmed running on Server1',
      '* ☑ Application confirmed accessible over HTTPS',
      '* ☑ No new errors logged since the fix was applied',
      '',
      'h3. Evidence',
      '',
      '<pre>',
      '[Command output]',
      '</pre>',
      '',
      'h3. Preventive action',
      '',
      '[Preventive measure or follow-up ticket]'
    ]
  },
  {
    name: 'ASI: main ticket',
    tip: 'The main ticket for an authorized service interruption: window, scope, impact, approval, the patch checklist for Server1, coordination steps and rollback plan. Add more servers with + Server checklist, then use Fill in to set the host names and KB article.',
    text: [
      'h3. Authorized Service Interruption',
      '',
      '|_. Window |_. Start |_. End |',
      '| Scheduled | [date and time] | [date and time] |',
      '',
      '*Scope of work:* [Work to be performed]',
      '*Impact:* [Expected user impact and duration]',
      '*Approval:* [Approver and approval reference]',
      '',
      'h3. Server checklist',
      '',
      '{{server checklist}}',
      '',
      'h3. Coordination',
      '',
      '* ☐ Stakeholders and service desk notified of the scheduled interruption',
      '* ☐ Backups verified for all servers in scope',
      '* ☐ Updates installed and servers rebooted',
      '* ☐ Services verified on all servers',
      '* ☐ Stakeholders and service desk notified of ASI completion',
      '',
      'h3. Rollback plan',
      '',
      '[Rollback procedure and decision point]'
    ]
  },
  {
    name: 'ASI: working note',
    tip: 'A status update partway through an authorized service interruption: updates completed per server, issues, services verified and remaining work. Use Fill in to set the host names and KB article.',
    text: [
      'h3. ASI status update: [time]',
      '',
      '*Status:* In progress. [2 of 3] servers complete.',
      '',
      'h3. Updates completed',
      '',
      '|_. Server |_. Update |_. Rebooted |_. Result |',
      '| Server1 | Patch | Yes | Completed |',
      '| Server2 | Patch | Yes | Completed |',
      '| Server3 | Patch | Pending | In progress |',
      '',
      'h3. Issues',
      '',
      'None.',
      '',
      'h3. Services verified',
      '',
      '* ☑ Server1: Services running',
      '* ☑ Server1: Application verified',
      '* ☑ Server2: Services running',
      '* ☑ Server2: Application verified',
      '* ☐ Server3: Services running',
      '* ☐ Server3: Application verified',
      '',
      'h3. Remaining work',
      '',
      '[Remaining work and estimated completion time]'
    ]
  },
  {
    name: 'ASI: closing note',
    tip: 'Closes an authorized service interruption: scheduled and actual times, results per server with completed and not completed totals, post-maintenance checks and deviations from plan. Count updates the totals from your checklist.',
    text: [
      'h3. ASI complete',
      '',
      '|_. Window |_. Start |_. End |',
      '| Scheduled | [date and time] | [date and time] |',
      '| Actual | [date and time] | [date and time] |',
      '',
      'h3. Server results',
      '',
      '* ☑ Server1: Patch installed and verified',
      '* ☑ Server2: Patch installed and verified',
      '* ☑ Server3: Patch installed and verified',
      '* ☐ Server4: Patch installed and verified',
      '',
      '*Completed (3 of 4):* Server1, Server2, Server3',
      '*Not completed (1):* Server4. [Reason and planned completion]',
      '',
      'h3. Post-maintenance checks',
      '',
      '* ☑ Services running on all servers',
      '* ☑ Sites and databases accessible',
      '* ☑ Monitoring alerts cleared',
      '* ☑ Stakeholders and service desk notified of ASI completion',
      '',
      'h3. Deviations from plan',
      '',
      'None.'
    ]
  }
];

// The checklist that "+ Server checklist" adds for each server. One step per line.
// Each line comes out as "Server1: <step>", then "Server2: <step>" for the next server, and so on.
window.PSServerChecklist = {
  server: 'Server',          // the first click gives Server1, the next Server2, and so on
  steps: [
    'Verify the backup completed successfully',
    'Set the server and its iDRAC node to Unmanaged in SolarWinds',
    'Stop the application services before patching',
    'Install Patch',
    'Verify Patch installed successfully',
    'Reboot the server',
    'Verify the server rebooted cleanly and is back online',
    'Test the application and confirm it is working correctly',
    'Set the server and its iDRAC node back to Managed in SolarWinds',
    'Verify the server and iDRAC node are all green in SolarWinds'
  ],
  // Words that "Fill in" offers to replace everywhere in the note in one step, as well as
  // each Server1, Server2 and so on. Matching is whole words, with the same capitals.
  fill: [
    { word: 'Patch', label: 'Patch', hint: 'KB article, for example KB5034441' }
  ]
};
