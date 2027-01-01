import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { gameSlug } from '../i18n';
import AdSlot from '../components/AdSlot';
import { siteStrings, sitePath } from '../woohop';
import { ROLE_CONFIGS, QUEST_SIZES, GOOD_ROLES, needsTwoFails } from '../constants/roles';

/*
 * 玩法頁：人數配置、角色、流程、任務人數、主持人怎麼帶、常見問題（2027-01-01 補厚，SEO 做在這頁）。
 * 文字全部在 src/locales/{lang}.json 的 rules；配置與任務人數從 constants/roles.js 算，不要寫死在文案裡。
 */
export default function Rules() {
  const { lang } = useParams();
  const { t, i18n } = useTranslation();
  const s = siteStrings(lang);
  // 直接拿這個語言的，不走 t()：還沒翻的語言不能退回中文
  const r = i18n.getResource(lang, 'translation', 'rules');
  const full = Boolean(r?.flow);

  return (
    <main id="main" className="game-main game-rules avalon-rules">
      <div className="page-head">
        <nav className="crumbs" aria-label="breadcrumb">
          <a href={sitePath(lang, 'home')}>{s.home}</a>
          <span>›</span>
          <a href={sitePath(lang, 'games')}>{s.navGames}</a>
          <span>›</span>
          <a href={`/${gameSlug}/${lang}`}>{t('nav.title')}</a>
          <span>›</span>
          <span>{t('nav.rules')}</span>
        </nav>
        <h1>{full ? r.heading : t('rules.title')}</h1>
        {full && <p>{r.intro}</p>}
      </div>

      {full ? <FullRules r={r} roleName={(role) => r[role] || t(`roles.${role}`)} sayLabel={s.sayLabel} /> : (
        <section className="panel prose">
          <p>{t('rules.description')}</p>
        </section>
      )}

      <p className="rules-back">
        <Link className="btn btn-lg btn-solid" to={`/${gameSlug}/${lang}`}>
          {t('home.start')}
        </Link>
      </p>

      {full && <AdSlot lang={lang} />}
    </main>
  );
}

function FullRules({ r, roleName, sayLabel }) {
  // 建議配置裡的特殊角色，不夠的人數用忠臣／爪牙補滿
  const team = (config, good) => {
    const special = config.roles.filter((role) => GOOD_ROLES.includes(role) === good);
    const rest = (good ? config.good : config.evil) - special.length;
    return [...special.map(roleName), ...(rest ? [`${roleName(good ? 'loyal' : 'minion')} ×${rest}`] : [])];
  };

  return (
    <>
      <ul className="rules-facts">
        {r.facts.map(([label, value]) => (
          <li key={label}>
            <span>{label}</span>
            <b>{value}</b>
          </li>
        ))}
      </ul>

      <section className="panel prose">
        <h2>{r.flowHeading}</h2>
        <ol>
          {r.flow.map((step) => <li key={step}>{step}</li>)}
        </ol>
      </section>

      <section className="panel prose">
        <h2>{r.setupHeading}</h2>
        <p>{r.setupNote}</p>
        <table className="avalon-table">
          <thead>
            <tr>{r.setupCols.map((col) => <th key={col} scope="col">{col}</th>)}</tr>
          </thead>
          <tbody>
            {Object.entries(ROLE_CONFIGS).map(([players, config]) => (
              <tr key={players}>
                <th scope="row">{players}</th>
                <td>
                  <span className="badge b-info">{config.good}</span>
                  <ul>{team(config, true).map((name) => <li key={name}>{name}</li>)}</ul>
                </td>
                <td>
                  <span className="badge b-new">{config.evil}</span>
                  <ul>{team(config, false).map((name) => <li key={name}>{name}</li>)}</ul>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel prose">
        <h2>{r.questHeading}</h2>
        <p>{r.questNote}</p>
        <table className="avalon-table is-quests">
          <thead>
            <tr>{r.questCols.map((col) => <th key={col} scope="col">{col}</th>)}</tr>
          </thead>
          <tbody>
            {Object.entries(QUEST_SIZES).map(([players, sizes]) => (
              <tr key={players}>
                <th scope="row">{players}</th>
                {sizes.map((size, i) => <td key={i}>{size}{needsTwoFails(players, i) && ' *'}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="panel prose">
        <h2>{r.rolesHeading}</h2>
        <dl className="avalon-roles">
          {r.roleList.map(([role, text]) => {
            const good = GOOD_ROLES.includes(role);
            return (
              <div key={role}>
                <dt>
                  {roleName(role)}
                  <span className={`badge ${good ? 'b-info' : 'b-new'}`}>{r.setupCols[good ? 1 : 2]}</span>
                </dt>
                <dd>{text}</dd>
              </div>
            );
          })}
        </dl>
      </section>

      <section className="panel prose rules-lead">
        <h2>{r.leadHeading}</h2>
        <div className="prompt-card">
          <span className="say">{sayLabel}</span>
          {r.leadSay}
        </div>
        <ul>
          {r.leadList.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
      </section>

      <section className="panel prose avalon-faq">
        <h2>{r.faqHeading}</h2>
        {r.faq.map(([question, answer]) => (
          <div key={question}>
            <h3>{question}</h3>
            <p>{answer}</p>
          </div>
        ))}
      </section>
    </>
  );
}
