import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import {
  ArrowDown, ArrowRight, ChevronDown, Files, GitFork, Globe2, MessageSquare, ScanLine,
  LockKeyhole, Search, ShieldCheck, SunMoon, Wifi, X,
} from 'lucide-react';
import { browserLanguage, dictionary, preference, savePreference } from '../i18n';
import type { Language, Theme, Translate } from '../i18n';
import { categories, description, tools } from '../tools';
import { useOffline } from './useOffline';
import { toolPath } from '../routes';

const Workbench = lazy(() => import('./Workbench'));
const ScanStudio = lazy(() => import('./scan/ScanStudio'));
type Category = (typeof categories)[number];
const base = import.meta.env.BASE_URL;
const repository = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/?$/.test(__REPO_URL__) ? __REPO_URL__.replace(/\/$/, '') : '';

function Hero({ t, language }: { t: Translate; language: Language }) {
  return <section className="hero" aria-labelledby="hero-title">
    <div className="hero-copy">
      <div className="local-pill"><LockKeyhole size={14} />{t('local')}</div>
      <h1 id="hero-title">{t('heroTitle')}</h1>
      <p>{t('heroDescription')}</p>
      <div className="row-actions">
        <a className="button primary" href={base + toolPath('scan')}><ScanLine size={19} />{t('scan')}</a>
        <a className="button secondary" href="#tools">{t('browse')} <ArrowDown size={17} /></a>
      </div>
    </div>
    <Suspense fallback={<p className="empty" role="status">{t('preparing')}</p>}>
      <Workbench tool={tools[0]} t={t} language={language} compact />
    </Suspense>
  </section>;
}

function Home({ t, language }: { t: Translate; language: Language }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>('all');
  const filter = query.trim().toLocaleLowerCase(language);
  const visible = tools.filter(tool => (category === 'all' || category === tool.category) &&
    [tool.id, t(tool.id), t(description(tool)), dictionary.en[tool.id], dictionary['zh-CN'][tool.id]]
      .some(text => text.toLocaleLowerCase(language).includes(filter)));

  return <>
    <Hero t={t} language={language} />
    <section id="tools" className="tool-directory" aria-labelledby="tools-title">
      <div className="directory-heading">
        <div><h2 id="tools-title">{t('toolsTitle')}</h2><p>{t('toolsIntro')}</p></div>
        <div className="search-box">
          <Search size={19} aria-hidden="true" />
          <input type="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={event => setQuery(event.target.value)} />
          {query && <button className="icon-button" aria-label={t('clearSearch')} onClick={() => setQuery('')}><X size={16} /></button>}
        </div>
      </div>
      <div className="filters" aria-label={t('navTools')} role="group">
        {categories.map(item => <button key={item} aria-pressed={category === item} onClick={() => setCategory(item)}>{t(item)}</button>)}
      </div>
      {visible.length ? <ul className="tool-grid">
        {visible.map(tool => <li key={tool.id}>
          <a className="tool-card" href={base + toolPath(tool.id)}>
            <div className={'tool-icon ' + tool.category}><tool.icon size={22} aria-hidden="true" /></div>
            <div className="tool-card-copy"><h3>{t(tool.id)}</h3><p>{t(description(tool))}</p></div>
            <ArrowRight className="tool-arrow" size={17} aria-hidden="true" />
          </a>
        </li>)}
      </ul> : <p className="empty" role="status">{t('noTools')}</p>}
    </section>
    <section id="privacy" className="privacy-band" aria-labelledby="privacy-title">
      <div className="privacy-mark"><ShieldCheck size={29} aria-hidden="true" /></div>
      <div><h2 id="privacy-title">{t('privacyTitle')}</h2><p>{t('privacyBody')} {t('privacyCache')}</p></div>
    </section>
  </>;
}

export default function App() {
  const [language, setLanguage] = useState<Language>(() => {
    const saved = preference('language');
    return saved === 'en' || saved === 'zh-CN' ? saved : browserLanguage(navigator.languages);
  });
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = preference('theme');
    return saved === 'dark' || saved === 'system' ? saved : 'light';
  });
  const [hash, setHash] = useState(window.location.hash);
  const [installHelp, setInstallHelp] = useState(false);
  const main = useRef<HTMLElement>(null);
  const offline = useOffline();
  const t: Translate = key => dictionary[language][key];
  const path = window.location.pathname.replace(/\/index\.html$/, '/').replace(/\/?$/, '/');
  const tool = tools.find(item => hash === '#tool/' + item.id || path === base + toolPath(item.id));

  useEffect(() => {
    document.documentElement.lang = language;
    savePreference('language', language);
  }, [language]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    savePreference('theme', theme);
  }, [theme]);
  useEffect(() => {
    const sync = () => setHash(window.location.hash);
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, []);
  useEffect(() => {
    if (tool) {
      window.scrollTo(0, 0);
      main.current?.focus({ preventScroll: true });
    } else if (['#tools', '#privacy'].includes(hash)) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash, tool]);

  return <>
    <a href="#main" className="skip" onClick={event => { event.preventDefault(); main.current?.focus(); }}>{t('skip')}</a>
    <header className="site-header">
      <div className="container header-inner">
        <a className="brand" href={base} aria-label="FileFree"><span><Files size={20} /></span>FileFree</a>
        <nav className="header-nav" aria-label={t('navTools')}><a href={base + '#tools'}>{t('navTools')}</a><a href={base + '#privacy'}>{t('navPrivacy')}</a></nav>
        <div className="header-actions">
          {repository && <a className="icon-button github" href={repository} aria-label={t('github')}><GitFork size={20} /></a>}
          <label className="preference" title={t('language')}><Globe2 size={17} aria-hidden="true" />
            <select aria-label={t('language')} value={language} onChange={event => setLanguage(event.target.value as Language)}>
              <option value="en">English</option><option value="zh-CN">简体中文</option>
            </select><ChevronDown size={13} aria-hidden="true" />
          </label>
          <label className="preference theme" title={t('theme')}><SunMoon size={18} aria-hidden="true" />
            <select aria-label={t('theme')} value={theme} onChange={event => setTheme(event.target.value as Theme)}>
              <option value="light">{t('light')}</option><option value="dark">{t('dark')}</option><option value="system">{t('system')}</option>
            </select><ChevronDown size={13} aria-hidden="true" />
          </label>
        </div>
      </div>
    </header>
    <main className="container" id="main" ref={main} tabIndex={-1}>
      {tool ? <Suspense fallback={<p className="empty" role="status">{t('preparing')}</p>}>
        {tool.id === 'scan' ? <ScanStudio t={t} language={language} /> :
          <Workbench key={tool.id} tool={tool} t={t} language={language} />}
      </Suspense> : <Home t={t} language={language} />}
    </main>
    <footer className="site-footer">
      <div className="container footer-inner">
        <div className="footer-brand"><strong>FileFree</strong><span>v{__VERSION__}</span></div>
        <span>{t('openSource')}</span>
        {repository ? <a href={repository}><GitFork size={16} />{t('github')}</a> :
          <span title={t('sourcePending')}><GitFork size={16} aria-hidden="true" />{t('sourcePending')}</span>}
        <a href={(repository || 'https://github.com/elite19526520776-jpg/FileFree') + '/issues'}>
          <MessageSquare size={16} aria-hidden="true" />{t('feedback')}
        </a>
        <div className="footer-status">
          <span role="status"><Wifi size={16} aria-hidden="true" />{t(offline.status === 'ready' ? 'offlineReady' :
            offline.status === 'pending' ? 'offlinePending' : 'offlineUnavailable')}</span>
          {offline.status === 'ready' && !offline.native && <button className="text-button" onClick={() => {
            if (offline.install) void offline.install();
            else setInstallHelp(value => !value);
          }} aria-expanded={offline.install ? undefined : installHelp}>{t('install')}</button>}
          {installHelp && <p className="install-help">{t('installHelp')}</p>}
        </div>
      </div>
    </footer>
  </>;
}
