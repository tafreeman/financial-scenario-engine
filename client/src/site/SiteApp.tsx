/**
 * SiteApp.tsx — GitHub Pages product site for Financial Scenario Engine
 * Visual system: ember/console design tokens (see brand/tokens.css)
 * Restyled to match the tafreeman portfolio design system.
 * All content is real; no invented metrics or fabricated features.
 */

import "./brand/ember-site.css";
import {
  ArrowRight,
  BarChart3,
  Bot,
  Database,
  Globe,
  Laptop,
  Lock,
  Rocket,
  Workflow,
  Zap,
} from "lucide-react";
import { GithubMark } from "./GithubMark";

const REPOSITORY_URL = "https://github.com/tafreeman/financial-scenario-engine";
const PROFILE_URL = "https://github.com/tafreeman";
// Relative on purpose: this site is published under /overview/ of the composed
// Pages artifact and the VitePress docs own the root one level up, so this
// resolves without hard-coding the Pages domain.
const DOCS_URL = "../";

const featureCards = [
  {
    title: "Deterministic engine — no LLM in the math",
    body: "Labor cost, burn, margin, EVM CPI/SPI/EAC, and portfolio aggregation all come from the TypeScript engine, while the LLM only turns your question into a structured request and optionally narrates the result.",
    icon: BarChart3,
  },
  {
    title: "Dual AI provider — cloud or fully local",
    body: "Choose OpenRouter (API key) or a local Ollama instance in Settings. The key is stored only in local SQLite and sent only to the endpoint you set, and the app sends no telemetry.",
    icon: Bot,
  },
  {
    title: "Local-first by design",
    body: "Project data lives in a portable local SQLite database, and the Express + React + Vite app runs on 127.0.0.1:3000 by default. No project data leaves the machine unless you choose a cloud provider or a remote endpoint.",
    icon: Lock,
  },
];

const workflow = [
  {
    step: "01",
    title: "Install and start",
    body: "npm run setup && npm start installs, builds, and starts the app, and then you open http://127.0.0.1:3000.",
  },
  {
    step: "02",
    title: "Choose a provider in Settings",
    body: "Select Ollama for fully local inference, or OpenRouter, which requires an API key. The Dashboard and Staffing tabs work without a provider, but asking a question needs one.",
  },
  {
    step: "03",
    title: "Ask a staffing or finance question",
    body: "Try \"What if we replace the Senior Dev with two Mid-level Devs?\" The engine recalculates burn, margin, and runway, and the LLM narrates the tradeoffs.",
  },
];

const pillars = [
  {
    title: "Vite for the Pages site",
    text: "The repository already uses React + Vite + Tailwind, so the GitHub Pages experience uses the same frontend toolchain instead of introducing an unrelated static-site stack.",
    icon: Rocket,
  },
  {
    title: "GitHub Pages-ready artifact",
    text: "A dedicated Vite config (vite.pages.config.ts) outputs a deployable artifact to client/dist-pages while leaving the local Express-backed application untouched.",
    icon: Globe,
  },
  {
    title: "Vitest unit tests + Playwright E2E",
    text: "Vitest covers the deterministic engine and the server, while Playwright checks the main user flows on every pull request and every push to main.",
    icon: Workflow,
  },
];

const metrics = [
  { label: "Primary language", value: "TypeScript" },
  { label: "Test suite", value: "Vitest unit + Playwright E2E" },
  { label: "Data layer", value: "Local SQLite" },
  { label: "Status", value: "BETA" },
];

export default function SiteApp() {
  return (
    <div className="site-shell">
      {/* ── HEADER ────────────────────────────────────────────────────── */}
      <header className="site-header">
        <div className="site-header-inner">
          <div className="site-brand">
            <div className="brand-icon" aria-hidden="true">
              <Zap size={20} strokeWidth={2.5} />
            </div>
            <div>
              <p className="brand-eyebrow">tafreeman</p>
              <span className="brand-name">financial-scenario-engine</span>
            </div>
          </div>

          <nav className="site-nav" aria-label="Site navigation">
            <a href="#features" className="nav-link">Features</a>
            <a href="#workflow" className="nav-link">Workflow</a>
            <a href="#architecture" className="nav-link">Architecture</a>
            {/* This site is deployed under /overview/ of the Pages artifact; the
                VitePress docs sit one level up at the site root. */}
            <a href={DOCS_URL} className="nav-link">Docs</a>
            <a href={PROFILE_URL} className="nav-link" aria-label="tafreeman profile" target="_blank" rel="noopener noreferrer">
              <GithubMark size={15} />
              Profile
            </a>
            <a href={REPOSITORY_URL} className="nav-btn" target="_blank" rel="noopener noreferrer">
              View Repository
              <ArrowRight size={14} />
            </a>
          </nav>
        </div>
      </header>

      {/* ── HERO ──────────────────────────────────────────────────────── */}
      <section className="hero-section">
        <div className="hero-grid-bg" aria-hidden="true" />
        <div className="hero-inner">
          <div className="hero-content">
            <p className="hero-eyebrow">
              <span className="eyebrow-dot" aria-hidden="true" />
              BETA &nbsp;·&nbsp; Local-first &nbsp;·&nbsp; TypeScript
            </p>

            <h1 className="hero-title">
              Project finance,{" "}
              <span className="hero-accent">deterministically</span>{" "}
              modelled.
            </h1>

            <p className="hero-body">
              A local-first simulator where a deterministic TypeScript engine produces all
              financial numbers, from labor cost, burn rate, and margin to EVM CPI/SPI/EAC and
              portfolio aggregation. The LLM only parses intent and narrates, and your project
              data stays in a local SQLite database.
            </p>

            <div className="hero-ctas">
              <a href="#architecture" className="cta-primary">
                Explore the architecture
                <ArrowRight size={16} />
              </a>
              <a href={`${REPOSITORY_URL}#readme`} className="cta-secondary">
                Read the README
              </a>
            </div>

            <dl className="hero-metrics">
              {metrics.map((m) => (
                <div key={m.label} className="hero-metric">
                  <dt className="metric-label">{m.label}</dt>
                  <dd className="metric-value">{m.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Social preview card */}
          <div className="hero-preview" aria-hidden="true">
            <div className="preview-signal-stripe" />
            <div className="preview-header">
              <span className="preview-eyebrow">financial-scenario-engine</span>
              <span className="preview-badge">BETA</span>
            </div>
            <img
              src={`${import.meta.env.BASE_URL}social-preview.png`}
              alt="Financial Scenario Engine — social preview"
              className="preview-image"
              loading="eager"
            />
            <div className="preview-footer">
              <span className="preview-lang">
                <span className="lang-dot ts" />
                TypeScript
              </span>
              <span className="preview-status">
                <span className="status-dot" />
                127.0.0.1:3000
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* ── FEATURE CARDS ─────────────────────────────────────────────── */}
      <section id="features" className="section-features">
        <div className="section-inner">
          <p className="section-eyebrow">Core capabilities</p>
          <h2 className="section-title">Engine-first architecture</h2>
          <div className="feature-grid">
            {featureCards.map((card) => {
              const Icon = card.icon;
              return (
                <article key={card.title} className="feature-card">
                  <div className="feature-icon">
                    <Icon size={22} strokeWidth={1.75} />
                  </div>
                  <h3 className="feature-title">{card.title}</h3>
                  <p className="feature-body">{card.body}</p>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── WORKFLOW ──────────────────────────────────────────────────── */}
      <section id="workflow" className="section-workflow">
        <div className="section-inner">
          <p className="section-eyebrow">Quick start</p>
          <h2 className="section-title">From install to first scenario</h2>
          <p className="section-subtitle">
            Three steps from a fresh clone to quantified staffing tradeoffs.
          </p>

          <div className="workflow-grid">
            {workflow.map((item) => (
              <div key={item.step} className="workflow-card">
                <span className="workflow-step">{item.step}</span>
                <h3 className="workflow-title">{item.title}</h3>
                <p className="workflow-body">{item.body}</p>
              </div>
            ))}
          </div>

          <div className="install-block">
            <p className="install-label">Install &amp; run</p>
            <div className="terminal-lines">
              <p className="term"><span className="term-prompt">$</span> npm run setup &amp;&amp; npm start</p>
              <p className="term dim"><span className="term-prompt">#</span> dev: npm run install:all &amp;&amp; npm run dev</p>
              <p className="term"><span className="term-prompt">$</span> open http://127.0.0.1:3000</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── ARCHITECTURE ──────────────────────────────────────────────── */}
      <section id="architecture" className="section-architecture">
        <div className="section-inner">
          <p className="section-eyebrow">Architecture</p>
          <h2 className="section-title">One repository, two delivery surfaces.</h2>
          <p className="section-subtitle">
            The local Express app is the tool you use, while GitHub Pages publishes the docs and this overview.
          </p>

          <div className="arch-grid">
            <div className="arch-rows">
              <ArchRow icon={Laptop} title="Local web app" body="React + Vite UI served by the Express runtime on 127.0.0.1:3000 by default, which you start with npm start." />
              <ArchRow icon={Database} title="SQLite data layer" body="Projects, staffing, rates, and config stay in a portable local database, with no remote storage." />
              <ArchRow icon={Bot} title="AI narrative layer" body="Runs on local Ollama or on OpenRouter (API key). The engine computes every number itself, while the AI only reads the question and writes prose." />
              <ArchRow icon={Globe} title="GitHub Pages site" body="Static Vite build (vite.pages.config.ts) written to client/dist-pages, which CI deploys on every push to main." />
            </div>

            <div className="pillars-panel">
              <p className="pillars-label">Publishing notes</p>
              {pillars.map((pillar) => {
                const Icon = pillar.icon;
                return (
                  <div key={pillar.title} className="pillar-card">
                    <div className="pillar-icon">
                      <Icon size={18} strokeWidth={1.75} />
                    </div>
                    <div>
                      <h4 className="pillar-title">{pillar.title}</h4>
                      <p className="pillar-body">{pillar.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ── FOOTER ────────────────────────────────────────────────────── */}
      <footer className="site-footer">
        <div className="footer-inner">
          <div className="footer-left">
            <span className="footer-brand">financial-scenario-engine</span>
            <span className="footer-sep">·</span>
            <a href={PROFILE_URL} className="footer-link">tafreeman</a>
            <span className="footer-sep">·</span>
            <a href={REPOSITORY_URL} className="footer-link">GitHub</a>
          </div>
          <div className="footer-right">
            <a href={PROFILE_URL} className="footer-link">← Back to profile</a>
          </div>
        </div>
      </footer>
    </div>
  );
}

function ArchRow({
  icon: Icon,
  title,
  body,
}: {
  icon: typeof Globe;
  title: string;
  body: string;
}) {
  return (
    <div className="arch-row">
      <div className="arch-icon">
        <Icon size={18} strokeWidth={1.75} />
      </div>
      <div>
        <h4 className="arch-title">{title}</h4>
        <p className="arch-body">{body}</p>
      </div>
    </div>
  );
}
