const m=MW;
function check(ok,description){if(!ok)throw Error(description);}
check(m.state.name==='Movie Writer Quick Start','Fresh library opens guide');
m.refreshNow();
check(m.pages===1,'Guide body must fit on one page, got '+m.pages);
check(m.blocks().filter(m.isSceneHeading).length===2,'Scene navigator');
const guide=m.state.id;
const body=m.serialize();
m.openWelcomeGuide();
check(Object.keys(m.lib()).length===1 && guide===m.state.id,'Reopen same guide');
await m.importFiles([{name:'Greenhouse.fountain',text:'INT. GREENHOUSE - DAY\n\nA pane opens.'}]);
check(m.state.name==='Greenhouse','Incoming file takes precedence');
const draft=m.state.id;
m.boot();
check(m.state.id===draft,'Later launch resumes the script');
m.openWelcomeGuide();
check(m.state.id===guide && JSON.stringify(m.serialize())===JSON.stringify(body),'Guide survives reopening');
return 'Fresh launch, one-page layout, navigator, import, resume and Help verified';
