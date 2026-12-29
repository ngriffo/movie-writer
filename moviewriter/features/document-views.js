(() => {
  const tabs = [...document.querySelectorAll('.document-tabs button')];
  const welcome = document.getElementById('welcome-card');
  const credit = document.getElementById('sample-credit');
  const pageMode = document.querySelector('.writing-view');
  const tools = document.querySelector('.top .tools');
  const narrow = matchMedia('(max-width:600px)');
  function placePageMode() {
    if (narrow.matches) tools.append(pageMode);
    else tools.before(pageMode);
  }
  narrow.addEventListener('change', placePageMode);
  placePageMode();
  const views = [() => { MW.board.close(); MW.insights.close(); }, () => MW.board.open(undefined, false), () => MW.insights.open(false)];
  tabs.forEach((tab, index) => {
    tab.onclick = views[index];
    tab.onkeydown = event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      const next = (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
      const target = tabs[event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : next];
      target.focus({preventScroll:true});
      target.click();
    };
  });
  let focusFrame;
  MW.on('document-view', view => {
    tabs.forEach(tab => {
      const active = tab.id === view + '-tab';
      tab.setAttribute('aria-selected', String(active));
    });
    const main = document.getElementById('main');
    if(!MW.NATIVE && main.inert !== (view !== 'script')) main.inert = view !== 'script';
    // Chrome forces a synchronous layout when changing the focused tab's tabIndex.
    // Coalesce intermediate views and let the new panel paint first.
    cancelAnimationFrame(focusFrame);
    focusFrame = requestAnimationFrame(() => {
      focusFrame = requestAnimationFrame(() => {
        for(const tab of tabs){
          const index = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
          if(tab.tabIndex !== index) tab.tabIndex = index;
        }
      });
    });
  });
  MW.on('load', () => {
    credit.hidden = MW.lib()[MW.state.id]?.source !== movieWriterDemo.source;
    if (MW.NATIVE || !credit.hidden) return;
    const url = new URL(location.href);
    if (['hound','penetration','valkaama'].includes(url.searchParams.get('sample'))) {
      url.searchParams.delete('sample');
      history.replaceState(history.state, '', url);
    }
  });
  MW.on('document-ready', () => {
    // The web version is a try-it-out page: greet visitors on every load,
    // until they have a script of their own. Then open straight into it.
    if (MW.NATIVE || welcome.open || /^#(write=|sides=|[a-z2-9]{4}-)/i.test(location.hash)) return;
    if (Object.values(MW.lib()).some(doc => doc.source !== movieWriterDemo.source && (doc.blocks || []).some(block => (block.x || '').trim()))) return;
    if (narrow.matches) document.activeElement?.blur(); // closing the card hands focus back, and on a phone that raises the keyboard
    welcome.showModal();
  });
  document.getElementById('fileIn').addEventListener('change', event => {
    if (welcome.open && event.target.files.length) welcome.close();
  }, true);
  welcome.onclick = event => {
    const button = event.target.closest('button');
    if (!button && event.target !== welcome) return;
    if (!button) {
      const box = welcome.getBoundingClientRect();
      if (event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom) return;
    }
    if (button?.value === 'import') { MW.ACTIONS.import(); return; }
    welcome.close();
    if (button?.value === 'sample') MW.showSample();
    if (button?.value === 'blank') { MW.insights.close(); MW.startWriting(); }
  };
})();
