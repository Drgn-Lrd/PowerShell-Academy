/*
  notetemplates.js - the note templates in the note editor's Templates menu.

  To change a template, or add one, edit this file. Each template has:
    name  - what the menu shows
    tip   - the text that shows when you hover over it in the menu
    text  - the template itself, written in Textile, one line per string

  Templates are written in Textile even when the editor is set to Markdown:
  the editor converts them. In a checklist line, use the characters
  "* ☐ " for a box to tick and "* ☑ " for a box that starts ticked.
  Text in [square brackets] is for you to replace. A line that reads
  {{server checklist}} becomes the server1 checklist from PSServerChecklist.

  PSServerChecklist (at the bottom) is the checklist that the "+ Server checklist"
  button adds, once per server: server1 the first time, then server2, and so on.
*/
window.PSNoteTemplates = [
  {
    name: 'Change note',
    tip: 'Record a change you made: a one-line summary, the steps, the result on each server, the command output and anything left to do.',
    text: [
      'h3. Summary',
      '',
      'One line: what was done and the result.',
      '',
      'h3. What was done',
      '',
      '* ☑ [Step, with the exact command or setting]',
      '* ☐ [Next step]',
      '',
      'h3. Result per server',
      '',
      '|_. Server |_. Result |_. Evidence |',
      '| LAB-WEB01 | Done | Attached screenshot |',
      '| LAB-WEB02 | Done | Command output below |',
      '',
      'h3. Command output',
      '',
      '<pre>',
      'PS> Get-Service -Name W3SVC -ComputerName LAB-WEB02',
      'Status   Name   DisplayName',
      '------   ----   -----------',
      'Running  W3SVC  World Wide Web Publishing Service',
      '</pre>',
      '',
      'h3. Follow-up',
      '',
      'What is left, and who has it.'
    ]
  },
  {
    name: 'Troubleshooting: working note',
    tip: 'An update while you are still working on a problem: what was reported, what you have checked, what you found so far and what you will try next.',
    text: [
      'h3. Status: investigating',
      '',
      '*Reported problem:* [What the user or the alert said, and when.]',
      '*Servers affected:* LAB-WEB01',
      '',
      'h3. What I have checked',
      '',
      '* ☑ Service status on LAB-WEB01',
      '* ☑ System and Application event logs for the last hour',
      '* ☐ IIS logs for errors',
      '* ☐ Certificate on the HTTPS binding',
      '',
      'h3. What I found so far',
      '',
      '[Findings, with the exact errors or values.]',
      '',
      '<pre>',
      'PS> Get-WinEvent -LogName System -MaxEvents 5 -ComputerName LAB-WEB01',
      '</pre>',
      '',
      'h3. Next steps',
      '',
      '# [The next thing to try]',
      '# [Who it is waiting on, if anyone]'
    ]
  },
  {
    name: 'Troubleshooting: closing note',
    tip: 'Wraps up a problem when the ticket closes: what was wrong, the root cause, the fix, how you proved it worked and how to stop it happening again.',
    text: [
      'h3. Resolved',
      '',
      '*Problem:* [One line on what was wrong, as the user saw it.]',
      '*Root cause:* [What actually caused it.]',
      '*Fix:* [What was changed, on which servers, with the exact command or setting.]',
      '',
      'h3. Verified',
      '',
      '* ☑ Service running on LAB-WEB01',
      '* ☑ Site loads over HTTPS',
      '* ☑ No new errors in the event log since the fix',
      '',
      'h3. Evidence',
      '',
      '<pre>',
      'PS> Get-Service -Name W3SVC -ComputerName LAB-WEB01',
      'Status   Name   DisplayName',
      '------   ----   -----------',
      'Running  W3SVC  World Wide Web Publishing Service',
      '</pre>',
      '',
      'h3. Preventing it next time',
      '',
      '[What would stop this happening again, or the follow-up ticket for it.]'
    ]
  },
  {
    name: 'ASI: working note',
    tip: 'For an authorized service interruption that is planned or under way, built around a checklist of servers: tick each one as it is done. Use + Server checklist to add the full checklist for each server.',
    text: [
      'h3. ASI: in progress',
      '',
      '|_. Window |_. Start |_. End |',
      '| Planned | [date and time] | [date and time] |',
      '',
      '*Work:* [What is being done, for example monthly patches.]',
      '*Impact:* [What users will notice, and for how long.]',
      '*Approved by:* [Name, and the approval reference.]',
      '',
      'h3. Servers',
      '',
      'Use + Server checklist to add the next server. Rename each serverN to the real server name.',
      '',
      '{{server checklist}}',
      '',
      'h3. Steps',
      '',
      '* ☑ Users and the help desk told about the window',
      '* ☑ Backup or snapshot taken',
      '* ☐ Updates installed and servers restarted',
      '* ☐ Services checked on every server',
      '* ☐ Users told it is over',
      '',
      'h3. Rollback plan',
      '',
      '[How to undo the change if it goes wrong, and the point at which you would decide to.]'
    ]
  },
  {
    name: 'ASI: closing note',
    tip: 'After an authorized service interruption: planned and actual times, the server checklist with a count of what is done and not done, the checks afterwards and anything that went differently from the plan.',
    text: [
      'h3. ASI complete',
      '',
      '|_. Window |_. Start |_. End |',
      '| Planned | [date and time] | [date and time] |',
      '| Actual | [date and time] | [date and time] |',
      '',
      'h3. Servers',
      '',
      '[Paste the server checklist from your working note here. Then put the cursor on the next line and press Count to add the totals.]',
      '',
      '* ☑ LAB-WEB01',
      '* ☑ LAB-WEB02',
      '* ☑ LAB-WEB03',
      '* ☑ LAB-SQL01',
      '* ☐ LAB-FS01',
      '',
      '*Done (4 of 5):* LAB-WEB01, LAB-WEB02, LAB-WEB03, LAB-SQL01',
      '*Not done (1):* LAB-FS01 [and why, and when it will be done]',
      '',
      'h3. Checks afterwards',
      '',
      '* ☑ Services running',
      '* ☑ Sites and databases reachable',
      '* ☑ Monitoring alerts cleared',
      '* ☑ Users and the help desk told it is over',
      '',
      'h3. Issues',
      '',
      '[Anything that went differently from the plan, or "None".]'
    ]
  }
];

// The checklist that "+ Server checklist" adds for each server. One step per line.
// Each line comes out as "Server1: <step>", then "Server2: <step>" for the next server, and so on.
window.PSServerChecklist = {
  server: 'Server',          // the first click gives Server1, the next Server2, and so on
  steps: [
    'Verify backups have been completed successfully',
    'Verify server and iDRAC node are set to unmanaged in SolarWinds',
    'Stop Services',
    'Install Patch',
    'Verify Patch installed correctly',
    'Reboot Server',
    'Verify Server Reboots successfully',
    'Test application to validate it is functioning correctly',
    'Set Server and iDRAC node back to managed in SolarWinds',
    'Verify Server and iDRAC node come back as all green in SolarWinds'
  ],
  // Words that "Fill in" offers to replace everywhere in the note in one step, as well as
  // each Server1, Server2 and so on. Matching is whole words, with the same capitals.
  fill: [
    { word: 'Patch', label: 'Patch', hint: 'KB article, for example KB5034441' }
  ]
};
