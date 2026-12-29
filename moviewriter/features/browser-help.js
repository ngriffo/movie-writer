(() => {
  const mw = window.MW;


  /* Movie Writer Help: one list of topics. Each topic is a disclosure row
     (details/summary) that opens to short how-to text, in the manner of the
     classic Mac OS Help Viewer. A filter field at the top narrows the list. */

  const k = s => '<kbd>' + s + '</kbd>';
  const menu = s => '<b>' + s + '</b>';

  const topics = [
    {id: 'start', title: 'Getting started', body: `
      <p>Choose ${menu('File → New Script')} and type a scene heading, such as INT. KITCHEN - NIGHT. Press Return and keep writing. Movie Writer formats the page for you.</p>
      <p>To open a script you already have, press ${k('⌘O')} or choose ${menu('File → Open')}. Movie Writer reads Final Draft (.fdx), Fade In, Fountain, Highland, PDF, Celtx, Trelby, Word (.docx), rich text, plain text and Movie Writer files. You can also drop a file on the window.</p>
      <p>A PDF opens as a script you can edit. It keeps the words, scenes, characters and dialogue. Read it through once, because a PDF does not say what each line is. A scanned script is only pictures of pages, so Movie Writer reads the words off each picture first. That takes about half a minute on a computer and longer on a phone, it works in English, and some words will come out wrong. If you have the original file, open that instead.</p>
      <p>Only have screenshots, such as sides from a casting app? Choose Open or Import and pick them all together. They become one script, and the pictures stay on your device. Take them so each one shows whole lines, and check the words afterward. A dark name stamped across the page makes more mistakes.</p>
      <p>To bring in many scripts at once, choose ${menu('File → Import Folder')}.</p>
      <p>Every script you open or start is kept under ${menu('File → Scripts')}. Click one to switch to it.</p>
      <p>Want to look around first? Open the sample screenplay, The Hound of the Baskervilles. It always opens as the original, so you can play with it freely. ${menu('Help → Quick Start')} opens a one page guide written as a script.</p>`,
      actions: [['New script', mw.ACTIONS.new], ['Open a file…', mw.ACTIONS.import], ['Scripts', mw.ACTIONS.library],
        ['Open the sample', () => mw.showSample()], ['Quick Start', () => mw.runCommand('Quick Start')]]},

    {id: 'saving', title: 'Saving and backing up', body: `
      <p>Your work saves automatically as you type and stays on this computer. Nothing is uploaded. Use File › Connect Folder to keep every script in a folder you choose, Dropbox and iCloud included. Screenplays you put in that folder show up in Scripts. Clearing this site's data removes the copy kept here, so keep a file of anything that matters.</p>
      <p>${k('⌘S')} saves right away and keeps a draft snapshot you can return to later.</p>
      <p>To keep a copy as a file:</p>
      <ul>
        <li>${menu('File → Save as Project…')} saves this script as one .moviewriter file, with everything in it.</li>
        <li>${menu('File → Back Up All Scripts…')} saves every script in one file.</li>
        <li>${menu('File → Restore from Backup…')} brings a backup back in.</li>
      </ul>
      <p>To move to another computer, save a project or backup file and open it there.</p>`,
      actions: [['Save project', () => mw.saveProject(true)], ['Back up all scripts', mw.ACTIONS.backupAll], ['Restore from backup', mw.ACTIONS.restoreBackup]]},

    {id: 'writing', title: 'Writing a scene', body: `
      <p>A screenplay is made of elements: Scene Heading, Action, Character, Parenthetical, Dialogue, Transition and Shot. The current element shows in the Element bar at the bottom of the window.</p>
      <ul>
        <li>${k('Return')} moves to the element that usually comes next, as in Final Draft. Scene Heading goes to Action. Character goes to Dialogue. Dialogue goes to Action. Press ${k('Tab')} there for the next Character.</li>
        <li>${k('Return')} on an empty line changes it. An empty Action becomes Character. An empty Character becomes Action.</li>
        <li>${k('Tab')} on an Action line makes a Character. After a character name, Tab makes a Parenthetical. Tab on an empty Character makes a Transition.</li>
        <li>Type ( on an empty dialogue line to start a parenthetical.</li>
        <li>Type INT. or EXT. at the start of an action line and it becomes a Scene Heading.</li>
        <li>${k('⌘1')} to ${k('⌘7')} set the element directly, in the order above. Or click a name in the Element bar.</li>
      </ul>
      <p>As you type, Movie Writer suggests character names, locations, times of day and transitions it has already seen. Use ${k('↑')} ${k('↓')} to choose and ${k('Tab')} or ${k('Return')} to accept.</p>
      <p>${k('⌘B')} bold, ${k('⌘I')} italic and ${k('⌘U')} underline work on selected text. Drag the Element bar to move it.</p>`},

    {id: 'find', title: 'Find, notes and drafts', body: `
      <ul>
        <li>${k('⌘F')} finds text. ${k('⌥⌘F')} finds and replaces.</li>
        <li>${k('⌘K')} opens Search. Type to find any command or scene by name. Try “title page” or a location.</li>
        <li>${k('⌘⇧M')} adds a note to the current line. On a phone, tap a line, then tap Note at the top. Tap the page beside a line to read its note. Choose ${menu('Show Notes')} to see them all.</li>
        <li>${k('⌘⇧S')} saves a draft. ${menu('Compare Drafts…')} shows what changed and lets you go back.</li>
        <li>${menu('Scene Takes…')} keeps other versions of a scene. Try a take, then choose Use in script for the one you want.</li>
      </ul>
      <p>Find is in the ${menu('Edit')} menu. Notes, drafts and takes are in the ${menu('Tools')} menu. Search finds them all.</p>`,
      actions: [['Search commands', mw.ACTIONS.palette], ['Find & replace', () => mw.runCommand('Find & Replace…')], ['Drafts', () => mw.runCommand('Compare Drafts…')]]},

    {id: 'pages', title: 'Pages, PDF and Final Draft files', body: `
      <p>The script is one long page for writing. Turn on ${menu('View → Separate Pages')} to see real pages with page breaks, exactly as they will print.</p>
      <p>Zoom with ${k('⌘+')} and ${k('⌘−')}. ${k('⌘0')} is actual size and ${k('⌘⇧0')} fits the page to the window. The zoom menu is also at the bottom right. ${menu('Tools → Go to Page…')} jumps to a page number.</p>
      <p>To send a script:</p>
      <ul>
        <li>${menu('File → Export PDF…')} makes a PDF.</li>
        <li>${menu('File → Save as Final Draft…')} makes a file that opens in Final Draft.</li>
        <li>${menu('File → Save as Fountain…')} makes a plain text Fountain file.</li>
        <li>${k('⌘P')} prints. Turn on ${menu('File → Print in Color')} to keep colors on paper.</li>
      </ul>
      <p>Scene numbers are in the ${menu('Format')} menu. ${menu('Automatic (CONT\'D)')} is there too, for print and Page View.</p>
      <p>If you opened a Final Draft script and also have its PDF, ${menu('File → Use Original PDF Page Breaks…')} matches your pages to that PDF. ${menu('File → Compare with Original PDF…')} shows the two side by side.</p>`,
      actions: [['Export PDF', mw.ACTIONS.exportPdf], ['Save as Final Draft', mw.ACTIONS.exportFdx], ['Export Fountain', mw.ACTIONS.exportFountain], ['Print', mw.ACTIONS.print]]},

    {id: 'title', title: 'Title page', body: `
      <p>Choose ${menu('Format → Title Page…')} to write the title, credit, author and contact details. Click a line on the page to change it.</p>
      <p>The title page is saved with the script and prints before page one.</p>`,
      actions: [['Edit title page', mw.ACTIONS.titlepage]]},

    {id: 'pictures', title: 'Pictures', body: `
      <p>Choose ${menu('Format → Insert Picture…')} to place a PNG, JPEG or GIF at the cursor. You can also drop a picture on the page.</p>
      <p>Select a picture and choose ${menu('Format → Format Picture…')} to change its alignment and size.</p>`},

    {id: 'dual', title: 'Dual dialogue', body: `
      <p>Dual dialogue puts two speeches side by side, for characters talking at the same time.</p>
      <ol>
        <li>Write the two speeches one after the other.</li>
        <li>Put the cursor in the second speech, or select both.</li>
        <li>Press ${k('⌘D')} or choose ${menu('Format → Dual Dialogue')}.</li>
      </ol>
      <p>Do the same again to put them back.</p>`},

    {id: 'revisions', title: 'Revisions and locked pages', body: `
      <p>Once a script goes out, use revisions so everyone can see what changed. These commands are in the ${menu('Tools')} menu.</p>
      <ul>
        <li>${menu('Lock Pages')} keeps page numbers fixed. New material gets A pages, such as 12A, instead of pushing every page down.</li>
        <li>${menu('Lock Scene Numbers')} does the same for scenes. ${menu('Omit Scene')} marks a cut scene as OMITTED and keeps its number.</li>
        <li>${menu('Start Revision')} begins marking changes in the first color, Blue. Changed lines get a mark in the margin.</li>
        <li>${menu('Next Revision Color')} finishes the current color and starts the next one.</li>
        <li>${menu('Print Revised Pages…')} prints only the pages that changed.</li>
        <li>${menu('Revisions…')} shows every revision, its color and its date.</li>
      </ul>`,
      actions: [['Revisions', () => mw.runCommand('Revisions…')], ['Lock pages', () => mw.runCommand('Lock Pages')]]},

    {id: 'board', title: 'Scene Board', body: `
      <p>The Board shows your scenes as index cards. Open it with ${k('⌘⇧B')}, the Board tab at the top, or ${menu('View → Scene Board')}.</p>
      <ul>
        <li>Drag a card to move the scene in the script.</li>
        <li>Double-click a card to open that scene in the script.</li>
        <li>Switch between Cards, Outline and Beats at the top of the Board. Beats is a free canvas for story beats.</li>
        <li>${menu('Board: Three-Act Structure')} splits the scenes into acts. ${menu('Board: New Beat')} adds a story beat.</li>
      </ul>`,
      actions: [['Open the Board', () => mw.board.open('cards')]]},

    {id: 'insights', title: 'Insights and character pages', body: `
      <p>Insights reads your whole script and shows it at a glance: page count and running time, scene lengths, who is on screen and when, day and night, and how long each character goes missing. Open it with ${k('⌘⇧I')} or the Insights tab.</p>
      <p>Click any number, bar or name to see the detail behind it. Click a scene to jump to it in the script.</p>
      <p>Click any name to open that character's page: how many scenes and lines they have, where they show up across the script, who they share scenes with, and all their dialogue, scene by scene.</p>
      <p>${menu('Export sides')} downloads a PDF of their scenes on the real script pages, with page numbers kept. Other scenes on those pages are crossed out, and START and END mark where each scene begins and ends. A checkbox adds scenes where the character is named but silent.</p>
      <p>${menu('Practice this part')} opens Movie Actor with that part, ready to run lines. Location pages can export a location list the same way.</p>`,
      actions: [['Open Insights', mw.ACTIONS.insights]]},

    {id: 'tableread', title: 'Table read', body: `
      <p>A table read plays the script aloud with your computer's voices. If no voices are available, it follows along silently so you can read at speed.</p>
      <ul>
        <li>${k('⌘⇧R')} opens Movie Actor's table read at the scene you are in. Press Start.</li>
        <li>${menu('Voices')} lets you choose a voice for each character. Men and women get a fitting voice when the script makes it clear.</li>
      </ul>
      <p>To practice your lines, choose your part in ${menu('Lines')}. Everyone else is read aloud, and it waits for you on your lines.</p>`,
      actions: [['Table read', () => mw.insights.read()], ['Cast voices', () => mw.runCommand('Cast Voices…')]]},

    {id: 'maker', title: 'Movie Maker', body: `
      <p>Click the logo to go from Movie Writer to Movie Maker, then Movie Actor, then back. Movie Maker opens the breakdown of the same script: every set, scene, prop and cast member.</p>
      <ul>
        <li>Words you tag in the script with ${k('⌥T')} appear on their set. Click ${k('+')} to add something the script doesn't mention.</li>
        <li>Click an item to check it off. Click a scene to open it in the script.</li>
        <li>PDF, or ${k('⌘P')}, saves a printable breakdown: all sets, a page for each set, and the props list.</li>
        <li>Schedule is the stripboard. Drag scenes from the Boneyard onto a day, and between days. Click a date to change it; later days follow, skipping your days off.</li>
        <li>Days off sets which weekdays you shoot, plus holidays and travel days.</li>
        <li>Click Description on a strip to type one line about the scene. Type a set's real location once, on its Breakdown page or on a strip, and all its scenes show it. After that, changing it on a strip changes only that scene.</li>
        <li>Set a day's call time, like 7am. Once its scenes have times, each one shows when it starts and the day shows wrap.</li>
        <li>Click Time on a strip to type how long it takes to shoot, like 1:30. Tab goes to the next one. Each day adds up.</li>
        <li>Add banner puts in lunch, a company move or a note. Drag it where you want it, and click it to change it.</li>
        <li>Shift-click or ${k('⌘')}-click strips to move several at once. ${k('⌘Z')} undoes. Double-click a strip to open its scene.</li>
        <li>Cast is the day out of days. It fills in from the board: S start, W work, H hold, F finish. Click a name to mark the days they are away. If they are scheduled on one of those days, it shows in red.</li>
        <li>Shots is your shot list. Pick a shoot day or a scene and click Add shot. Return adds the next one, and Tab goes across to size, angle, move, lens and time. Drag a shot to move it.</li>
        <li>Shots number themselves: 1, 1A, 1B, leaving out I and O. Click the box when you have a shot. Its number stays the same after that, even if you move things around.</li>
        <li>Click Boards to see your shots as a storyboard. Click a frame to add a picture, or drag one onto it. Drop several at once and they go on the next shots.</li>
        <li>In Shots, Display chooses the columns and the frame shape. PDF saves the list or the storyboard, for the day or scene you are on or for all your shots. A shot without a picture prints as an empty frame.</li>
        <li>Call Sheets makes a sheet for each shoot day. Scenes, start times, cast and what each scene needs come from Schedule and Breakdown. Click anything faint to type it: addresses, the hospital, actors, their times, the crew. Tab goes to the next one. Click a scene, a time at the top or the date to change it in Schedule, then Back to Call Sheet.</li>
        <li>Actors, addresses and crew are typed once and show on every day. Crew times, meals, radio channels and late numbers carry on from the day before until you change them.</li>
        <li>Move times changes the crew call. Move everyone takes every time on the sheet with it. If an actor is ready after their scene starts, it shows in red.</li>
        <li>On a call sheet, Display chooses which parts show. The PDF is the front and the crew page, without anything you left empty. Addresses in it open in Maps.</li>
        <li>Send, beside PDF, makes a link to the call sheet, the one-line schedule, the shot list or the day out of days, with a message ready to go. On a call sheet, each person picks their name once and sees their own day first, with their times, scenes and maps. They can add it to their calendar, and tap Got it to text the first number under If you are late. Anyone with the link can read it.</li>
        <li>When times change, open Send again. It shows who changed. Update the link puts the new times behind the link you already sent, and the message names the people to tell.</li>
        <li>QR code makes a page to print or tape up. Take it down closes the link for everyone. Links close by themselves two weeks after the last shoot day.</li>
        <li>Click the top of the page to add a picture, your company and the crew. It prints on the first page of every PDF.</li>
        <li>Display changes the text size, the spacing and the grid lines. Details hides or shows the second line on each strip. Cast shows names or cast numbers, with a list of who is who at the top.</li>
        <li>In Schedule, PDF gives you a choice: the full schedule, the one-line schedule with one line per scene, or the day out of days.</li>
      </ul>`,
      actions: [['Open Movie Maker', () => mw.maker?.enter()]]},

    {id: 'actor', title: 'Movie Actor', body: `
      <p>Click the logo until it says Movie Actor, then choose your part. On a phone, tap Actor at the bottom of the screen, and × to come back.</p>
      <ul>
        <li>Lines reads everyone else aloud and waits for you. Press Start, say your line, then press Next line, or ${k('Space')}.</li>
        <li>Hands-free moves on by itself when you stop talking. The microphone is on only while a scene is running, and only hears how loud the room is. It records nothing.</li>
        <li>Show, First letters and Hide change how much of your line you see. Peek uncovers it when you are stuck.</li>
        <li>At the end of a scene, the lines you peeked at come back so you can run just those.</li>
        <li>Lines you peek at are kept under Lines to work on, above Start. Say one twice without peeking and it leaves the list.</li>
        <li>Add note, under your line, keeps your own thoughts on it. The note is hidden while the scene runs. Notes stay on this device and are not in the script.</li>
        <li>When a new version of the script changes your lines, Changed lines shows only what is different. Press I know them when you have learned them.</li>
        <li>Table Read reads the whole script aloud, scene by scene.</li>
        <li>Sides lists your scenes. Save PDF, or ${k('⌘P')}, saves them on the real script pages. Copy link, or Send link on a phone, makes a link to the scenes you ticked: the actor opens it and can rehearse them right away. Anyone with the link can read those scenes. If you change them, send a new link. When the script has a shooting schedule, choose a day to see your times, where to go and your scenes in the order they are shot. Run the day runs them in that order.</li>
        <li>Voices changes the voice for each character. Choose Recorded to have a person read the other parts instead: pick a scene, press Record, read each line and press Next line. If a line changes in the script, only that line needs recording again.</li>
        <li>Self Tape films you while the other parts are read, and waits for your lines. Hold the phone upright or sideways. For other parts that are loud and clear in the video, choose Record them under Other parts first. Save sends a take to your phone or computer.</li>
        <li>Recordings and takes stay on this device. They are not sent anywhere, and they do not appear on your other devices.</li>
      </ul>`,
      actions: [['Open Movie Actor', () => mw.actor?.enter()]]},

    {id: 'production', title: 'Breakdown and reports', body: `
      <p>Select a word such as a prop or a costume and press ${k('⌥T')} to tag it for the breakdown.</p>
      <p>${menu('Reports…')} lists scenes, characters and locations, with breakdown sheets for each scene. ${menu('Export Stripboard CSV')} saves a file you can open in a scheduling program or spreadsheet.</p>`,
      actions: [['Reports', () => mw.runCommand('Reports…')]]},

    {id: 'workspace', title: 'Workspace and appearance', body: `
      <ul>
        <li>${k('⌘\\')} shows or hides the sidebar. Click a scene there to jump to it. Drag its edge to resize it.</li>
        <li>${k('⌘⇧F')} is Focus: just the page, on the whole screen. Press Esc to come back. To keep Focus inside the window, turn off Seamless Focus in Workspace settings. On a phone, choose Focus from the ••• menu and tap × to come back.</li>
        <li>On an iPhone, the address bar goes away when you open Movie Writer from the Home Screen. In Safari, tap Share, then Add to Home Screen. Scripts there are kept apart from the ones in Safari, so save a copy of a script first and open it there.</li>
        <li>Workspace settings (the panel button in the toolbar) puts the everyday choices in one place: separate pages, scene numbers, how scene headings look, centering the typing line, spotlighting the current line, typing suggestions, and which panels show.</li>
        <li>Appearance can be Light, Dark, or Black Desk with a light page. Choose it from the appearance button in the toolbar, or press ${k('⌘⇧D')} to cycle through them. Workspace settings has more choices for the desk and paper.</li>
        <li>Right-click the toolbar to customize it. Add, remove or reorder its buttons, including Bold, Italic, Underline, an Element picker and Dual Dialogue. Or tick Text tools in the toolbar in Workspace settings. ${menu('View → Customize Toolbar…')} does the same.</li>
        <li>In Workspace settings, under Layouts and sidebar tabs, you can save a layout, reorder sidebar tabs, or open a panel in its own window.</li>
        <li>In Safari on a Mac, choose ${menu('File → Add to Dock')} to use Movie Writer in its own app window.</li>
      </ul>`,
      actions: [['Workspace settings', () => mw.runCommand('Workspace Settings…')], ['Customize toolbar', () => mw.runCommand('Customize Toolbar…')]]},

    {id: 'cowrite', title: 'Write Together', cowrite: true, body: `
      <p>Two people can write in one script at the same time, from anywhere. No account.</p>
      <ol>
        <li>Choose ${menu('File → Write Together…')} and copy the link. Send it to your partner.</li>
        <li>They open it, type their name and ask to join.</li>
        <li>You let them in. Nothing is sent before that.</li>
      </ol>
      <p>You see each other’s cursor and changes as you type. Undo only takes back your own writing. Click the two heads in the toolbar to see who is here, or to leave.</p>
      <p>Your script goes straight from your computer to theirs, locked on the way. We never see it. Public servers only introduce the two computers. Your partner’s computer can see your internet address, as in a video call.</p>
      <p>Your drafts and notes stay with you unless you tick the box. Vision pictures always stay with you. You each keep a full copy. If one of you goes offline, keep writing. You catch up when you both have the script open.</p>
      <p>Some office and school networks block direct connections. If you can’t connect, try home Wi-Fi or a phone hotspot.</p>`,
      actions: [['Write Together', () => mw.together.open()]]},

    {id: 'keys', title: 'Keyboard shortcuts', body: `
      <p>On Windows, use Ctrl where you see ${k('⌘')}, Alt where you see ${k('⌥')}, Shift where you see ${k('⇧')}, and Enter where you see Return. On a Mac, if the browser keeps one of these for itself, hold Control instead of ${k('⌘')}.</p>
      <h4>Look</h4>
      <dl class="help-keys">
        <dt>${k('⌘⇧D')}</dt><dd>Switch between light, dark and Black Desk</dd>
        <dt>${k('⌘⇧F')}</dt><dd>Focus, just the page on the whole screen. Esc to come back</dd>
        <dt>${k('⌘\\')}</dt><dd>Show or hide the sidebar</dd>
        <dt>${k('⌘+')} ${k('⌘−')}</dt><dd>Zoom in, zoom out</dd>
        <dt>${k('⌘0')} ${k('⌘⇧0')}</dt><dd>Actual size, fit to width</dd>
        <dt>${k('⌘⇧P')}</dt><dd>Page View</dd>
      </dl>
      <h4>While you write</h4>
      <dl class="help-keys">
        <dt>${k('Return')}</dt><dd>Next element: scene heading to action, character to dialogue, dialogue to action</dd>
        <dt>${k('Return')}</dt><dd>On an empty line, action becomes character and character becomes action</dd>
        <dt>${k('Tab')}</dt><dd>Action to character, or dialogue to parenthetical</dd>
        <dt>${k('(')}</dt><dd>On an empty dialogue line, starts a parenthetical</dd>
        <dt>${k('int.')} ${k('ext.')}</dt><dd>Typed on an action line, makes a scene heading</dd>
        <dt>${k('↑')} ${k('↓')} ${k('Return')}</dt><dd>Pick a suggested name, place or time</dd>
        <dt>${k('⌘1')} to ${k('⌘7')}</dt><dd>Scene heading, action, character, parenthetical, dialogue, transition, shot</dd>
        <dt>${k('⌘B')} ${k('⌘I')} ${k('⌘U')}</dt><dd>Bold, italic, underline</dd>
        <dt>${k('⌘D')}</dt><dd>Dual dialogue</dd>
        <dt>${k('⌘Z')} ${k('⌘⇧Z')}</dt><dd>Undo, redo</dd>
      </dl>
      <h4>Find, notes and drafts</h4>
      <dl class="help-keys">
        <dt>${k('⌘K')}</dt><dd>Search every command and scene</dd>
        <dt>${k('⌘F')} ${k('⌥⌘F')}</dt><dd>Find, find and replace</dd>
        <dt>${k('⌘⇧M')}</dt><dd>Add a note to this line</dd>
        <dt>${k('⌘⇧S')}</dt><dd>Save a draft</dd>
        <dt>${k('⌥T')}</dt><dd>Tag the selected words for breakdown</dd>
      </dl>
      <h4>Go to</h4>
      <dl class="help-keys">
        <dt>${k('⌘⇧B')}</dt><dd>Scene Board</dd>
        <dt>${k('⌘⇧I')}</dt><dd>Insights</dd>
        <dt>${k('⌥⌘V')}</dt><dd>Vision board</dd>
        <dt>${k('⌘⇧R')}</dt><dd>Start or stop the table read</dd>
        <dt>${k('Esc')}</dt><dd>Close what is open</dd>
      </dl>
      <h4>Files</h4>
      <dl class="help-keys">
        <dt>${k('⌘O')}</dt><dd>Open a script</dd>
        <dt>${k('⌘S')}</dt><dd>Save now</dd>
        <dt>${k('⌘P')}</dt><dd>Print</dd>
        <dt>${k('⌘/')}</dt><dd>Open this list</dd>
      </dl>
`},

    {id: 'feedback', title: 'Send feedback', body: `
      <p>Found a problem, or something you wish Movie Writer did? Choose ${menu('Help → Send Feedback')}. It opens an email with your browser and page count filled in. Write what happened and send it.</p>`,
      actions: [['Send feedback', () => sendFeedback()]]},

    {id: 'privacy', title: 'Privacy', body: `
      <p>Your scripts stay on this computer. The privacy page says exactly what Movie Writer sends, and what it never sees.</p>`,
      actions: [['Open the privacy page', () => window.open('https://movie-writer.vercel.app/privacy')]]}
  ];

  function sendFeedback() {
    const ua = navigator.userAgent;
    const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
    const os = /Mac/.test(ua) ? 'Mac' : /Win/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : 'Other';
    const body = 'What happened, or what would make Movie Writer better?\n\n\n\n---\n' + br + ' on ' + os + ' · ' + (mw.pages || '?') + ' pages · Movie Writer web';
    location.href = 'mailto:nicholasgriffo@icloud.com?subject=' + encodeURIComponent('Movie Writer feedback') + '&body=' + encodeURIComponent(body);
  }

  if (window.isSecureContext && location.protocol !== 'file:' && 'serviceWorker' in navigator) {
    const saving = topics.find(t => t.id === 'saving');
    saving.body += '<p>Want to write without a connection? Choose Enable offline writing below once, while you are online.</p>';
    saving.actions.push(['Enable offline writing', async () => {
      mw.toast('Preparing offline writing…');
      let timeout;
      try {
        await navigator.serviceWorker.register('/sw.js');
        await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => {
          timeout = setTimeout(() => reject(new Error('timeout')), 20000);
        })]);
        mw.toast('Offline writing is ready on this computer.');
      } catch {
        mw.toast('Offline writing could not be enabled. Check your connection and try again.', 6000);
      } finally { clearTimeout(timeout); }
    }]);
  }

  const style = document.createElement('style');
  style.textContent = `
    #browser-help-dialog{position:fixed;z-index:110;inset:auto;top:var(--drop-y,70px);left:var(--drop-x,auto);right:auto;background:var(--panel-solid);color:var(--text);font-family:var(--sans);border:1px solid var(--hair2);border-radius:14px;padding:0;width:var(--drop-w,420px);height:min(calc(100vh - var(--drop-y,70px) - 16px),640px);margin:0;overflow:hidden;box-shadow:0 18px 50px rgba(0,0,0,.2),0 2px 6px rgba(0,0,0,.06)}
    #browser-help-dialog[open]{display:flex;flex-direction:column}
    #browser-help-dialog .help-head{padding:16px 18px 12px;border-bottom:1px solid var(--hair2)}
    #browser-help-dialog .help-top{display:flex;align-items:baseline;justify-content:space-between;gap:12px}
    #browser-help-dialog .help-search{display:block;width:100%;box-sizing:border-box;margin:10px 0 0;padding:6px 10px;border:1px solid var(--hair2);border-radius:8px;background:transparent;color:var(--text);font:14px var(--sans);outline:none}
    #browser-help-dialog .help-search::placeholder{color:var(--faint)}
    #browser-help-dialog .help-search:focus{border-color:var(--dim)}
    #browser-help-dialog .help-list{flex:1;min-height:0;overflow:auto;padding:4px 18px 16px;overscroll-behavior:contain}
    #browser-help-dialog details{border-bottom:1px solid var(--hair2)}
    #browser-help-dialog details:last-of-type{border-bottom:0}
    #browser-help-dialog summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:10px;padding:10px 2px;font:var(--ui-action);color:var(--text);border-radius:6px;user-select:none}
    #browser-help-dialog summary::-webkit-details-marker{display:none}
    #browser-help-dialog summary::before{content:'';flex:none;width:0;height:0;border-left:6px solid var(--dim);border-top:4.5px solid transparent;border-bottom:4.5px solid transparent;transition:transform .15s ease;margin-left:2px}
    #browser-help-dialog details[open]>summary::before{transform:rotate(90deg)}
    #browser-help-dialog summary:hover::before{border-left-color:var(--text)}
    #browser-help-dialog summary:focus-visible{outline:1px solid var(--dim);outline-offset:2px}
    #browser-help-dialog .help-body{padding:0 2px 14px 18px;font:13px/1.55 var(--sans);color:var(--dim)}
    #browser-help-dialog .help-body p{margin:0 0 10px}
    #browser-help-dialog .help-body ul,#browser-help-dialog .help-body ol{margin:0 0 10px;padding-left:18px}
    #browser-help-dialog .help-body li{margin:0 0 6px;padding-left:2px}
    #browser-help-dialog .help-body b{font-weight:500;color:var(--text)}
    #browser-help-dialog kbd{font:11px/1 var(--mono);color:var(--text);border:1px solid var(--hair2);border-radius:4px;padding:2px 5px;white-space:nowrap;background:transparent}
    #browser-help-dialog .help-keys{display:grid;grid-template-columns:max-content 1fr;gap:8px 18px;margin:4px 0 12px;align-items:baseline}
    #browser-help-dialog .help-body h4{margin:16px 0 6px;font:500 13px/1.4 var(--sans);color:var(--text)}
    #browser-help-dialog .help-keys dt{white-space:nowrap}
    #browser-help-dialog .help-keys dd{margin:0}
    #browser-help-dialog .help-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
    #browser-help-dialog .help-actions button{font:var(--ui-action);color:var(--text);background:transparent;border:1px solid var(--hair2);border-radius:var(--ui-radius);min-height:var(--ui-row);padding:5px 12px;cursor:pointer}
    #browser-help-dialog .help-actions button:hover{border-color:var(--dim)}
    #browser-help-dialog .help-empty{padding:18px 2px;color:var(--faint);font:14px var(--sans)}
    #browser-help-dialog .help-foot{margin:14px 0 0;font:12px/1.5 var(--sans);color:var(--faint)}
    #browser-help-dialog .help-foot a{color:inherit}
  `;
  document.head.append(style);

  const dialog = document.createElement('dialog');
  dialog.id = 'browser-help-dialog';
  dialog.setAttribute('aria-labelledby', 'browser-help-title');
  const shown = topics.filter(t => (!t.cowrite || mw.together) && !(mw.NATIVE && t.id === 'feedback'));
  if (mw.NATIVE) {
    const saving = topics.find(t => t.id === 'saving');
    saving.body = '<p>Your work saves automatically as you type and stays on this computer.</p><p>' +
      menu('File → Save As…') + ' saves this script as one .moviewriter file, with everything in it.</p>';
    saving.actions = saving.actions.slice(0, 1);
    const workspace = topics.find(t => t.id === 'workspace');
    workspace.actions = workspace.actions.slice(0, 2);
    workspace.body = workspace.body.replace(/<li>In Safari.*?<\/li>/, '');
    const pages = topics.find(t => t.id === 'pages');
    pages.actions[0][1] = mw.ACTIONS.print;
    pages.body = pages.body.replace('File → Export PDF…', 'File → Print / Export PDF…');
  }
  dialog.innerHTML = `<div class="help-head"><div class="help-top"><h2 id="browser-help-title">Movie Writer Help</h2>
      <button type="button" class="btn" data-help-close>Done</button></div>
      <input type="text" class="help-search" placeholder="Search help" aria-label="Search help" autocomplete="off" spellcheck="false"></div>
    <div class="help-list">${shown.map(t => `<details data-topic="${t.id}"><summary>${t.title}</summary><div class="help-body">${t.body}${
      t.actions ? '<div class="help-actions">' + t.actions.map((a, i) => `<button type="button" data-help-run="${t.id}:${i}">${a[0]}</button>`).join('') + '</div>' : ''
    }</div></details>`).join('')}
      <p class="help-empty" hidden>No topics match. Try a shorter word.</p>
      <p class="help-foot">Every command is also in the menus at the top, and in the command bar (⌘K). </p></div>`;
  document.body.append(dialog);

  const search = dialog.querySelector('.help-search');
  const rows = [...dialog.querySelectorAll('details')];
  const empty = dialog.querySelector('.help-empty');
  const words = new Map(rows.map(d => [d, d.textContent.toLowerCase()]));
  let manual = null; // which topics the reader had open before searching

  function filter() {
    const q = search.value.trim().toLowerCase();
    if (!q) {
      rows.forEach(d => { d.hidden = false; if (manual) d.open = manual.has(d); });
      manual = null;
      empty.hidden = true;
      return;
    }
    if (!manual) manual = new Set(rows.filter(d => d.open));
    const terms = q.split(/\s+/);
    let any = false;
    for (const d of rows) {
      const hit = terms.every(term => words.get(d).includes(term));
      d.hidden = !hit;
      d.open = hit;
      any ||= hit;
    }
    empty.hidden = any;
  }
  search.addEventListener('input', filter);

  dialog.addEventListener('click', event => {
    if (event.target === dialog) { dialog.close(); return; }
    if (event.target.closest('[data-help-close]')) { dialog.close(); return; }
    const run = event.target.closest('[data-help-run]');
    if (!run) return;
    const [id, i] = run.dataset.helpRun.split(':');
    const action = topics.find(t => t.id === id).actions[+i][1];
    dialog.close();
    action();
  });
  dialog.addEventListener('keydown', event => { if (event.metaKey || event.ctrlKey) return; event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); dialog.close(); } });
  // a dropdown, not a card over the app: click anywhere outside closes it
  document.addEventListener('pointerdown', event => {
    if (dialog.open && !dialog.contains(event.target) && !event.target.closest('#browser-help')) dialog.close();
  }, true);
  dialog.addEventListener('close', () => { if (search.value) { search.value = ''; filter(); } });

  // open(topic) goes straight to one topic, such as the keyboard shortcuts
  function open(id) {
    window.mwDropUnder?.(dialog, document.getElementById('browser-help'), Math.min(420, innerWidth - 16));
    if (!dialog.open) dialog.show();
    const list = dialog.querySelector('.help-list'), row = id && rows.find(d => d.dataset.topic === id);
    if (search.value) { search.value = ''; filter(); }
    if (row) rows.forEach(d => { d.open = d === row; });
    list.scrollTop = row ? row.offsetTop - list.offsetTop : 0;
    if (row) row.querySelector('summary').focus({preventScroll: true}); else search.focus();
  }
  mw.help = {open};
  const topicOpen = id => dialog.open && rows.find(d => d.dataset.topic === id)?.open;
  mw.ACTIONS.keys = () => topicOpen('keys') ? dialog.close() : open('keys');
  document.getElementById('browser-help')?.addEventListener('click', () => dialog.open ? dialog.close() : open());
})();
