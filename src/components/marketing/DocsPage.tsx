import { useEffect, useState } from 'react';
import { ArrowLeftIcon, ArrowUpRightIcon, CaretRightIcon } from '@phosphor-icons/react';
import { Brand } from './Brand';
import './marketing.css';

const sections = [
  { id: 'intro', label: 'Overview' },
  { id: 'spaces-library', label: 'Spaces Library' },
  { id: 'build', label: 'Build a space' },
  { id: 'sdk', label: 'SDK principles' },
  { id: 'review', label: 'Review & publish' },
  { id: 'install', label: 'Install on a server' },
] as const;

export function DocsPage() {
  const [active, setActive] = useState<string>('intro');

  useEffect(() => {
    const nodes = sections
      .map((s) => document.getElementById(s.id))
      .filter((n): n is HTMLElement => Boolean(n));
    if (!nodes.length) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target?.id) setActive(visible.target.id);
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0.1, 0.4, 0.7] },
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="marketing docs" data-motion="off">
      <a className="marketing__skip" href="#main">
        Skip to content
      </a>
      <header className="marketing__header wrap">
        <Brand />
        <nav className="marketing__nav" aria-label="Docs navigation">
          <a href="/">Product</a>
          <a href="/docs" aria-current="page">
            Docs
          </a>
        </nav>
        <div className="marketing__nav-actions">
          <a className="m-button m-button--small m-button--white" href="/login">
            Log in
            <ArrowUpRightIcon size={16} />
          </a>
        </div>
      </header>

      <main id="main" className="docs__shell wrap">
        <aside className="docs__toc" aria-label="On this page">
          <p className="docs__toc-label">On this page</p>
          <ul>
            {sections.map((s) => (
              <li key={s.id}>
                <a href={`#${s.id}`} className={active === s.id ? 'is-active' : undefined}>
                  {s.label}
                </a>
              </li>
            ))}
          </ul>
        </aside>

        <article className="docs__content">
          <p className="m-eyebrow">Developer docs · early</p>
          <h1>Build on Saibi</h1>
          <p className="docs__lede">
            First-party spaces cover chat, forums, knowledge, repos, and more. The Spaces Library
            lets you ship custom space UIs that install beside them — reviewed, sandboxed, and
            owned by the community that installs them.
          </p>

          <section id="intro">
            <h2>Overview</h2>
            <p>
              These docs are for developers extending Saibi. Today the product ships typed first-party
              spaces. Next up is a paid Spaces Library: packages you build with a Saibi SDK, submit
              for review, and let server owners install like any other sidebar space.
            </p>
            <div className="docs__callout">
              <strong>Status.</strong> The SDK and review pipeline are in design. This page is the
              first public stub so the model is clear while we build it.
            </div>
          </section>

          <section id="spaces-library">
            <h2>Spaces Library</h2>
            <p>
              A custom space is a full workspace surface: a main pane plus an optional right rail,
              wired into Saibi membership, roles, and navigation. Owners discover reviewed packages
              in the library and add them to a server the same way they add chat or knowledge.
            </p>
            <ul>
              <li>
                <CaretRightIcon size={16} />
                Paid feature for servers that install or publish custom spaces
              </li>
              <li>
                <CaretRightIcon size={16} />
                Public listing only after Saibi team review
              </li>
              <li>
                <CaretRightIcon size={16} />
                Private / org-scoped packages for your own servers (planned)
              </li>
            </ul>
          </section>

          <section id="build">
            <h2>Build a space</h2>
            <p>Every custom space defines two surfaces:</p>
            <ol>
              <li>
                <strong>Main pane</strong> — the primary experience when the space is selected.
              </li>
              <li>
                <strong>Right rail</strong> — contextual tools, members, or metadata beside the main
                pane (optional but recommended).
              </li>
            </ol>
            <p>
              Packages declare metadata (name, description, icon), permissions they need, and the
              UI entry points. Members never leave Saibi to use your space.
            </p>
          </section>

          <section id="sdk">
            <h2>SDK principles</h2>
            <p>
              Extensions talk to Saibi through a sandboxed SDK. That keeps communities safe and
              keeps you off raw database access.
            </p>
            <ul>
              <li>
                <CaretRightIcon size={16} />
                No service-role keys or direct Postgres from extension code
              </li>
              <li>
                <CaretRightIcon size={16} />
                Typed APIs for membership, roles, messages, and space state
              </li>
              <li>
                <CaretRightIcon size={16} />
                Capability declarations reviewed with the package
              </li>
              <li>
                <CaretRightIcon size={16} />
                Isolation per server install
              </li>
            </ul>
          </section>

          <section id="review">
            <h2>Review &amp; publish</h2>
            <ol>
              <li>Build and package with the SDK.</li>
              <li>Submit for Saibi review (security, UX fit, capability scope).</li>
              <li>On approval, publish to the Spaces Library — or keep it private to your org.</li>
              <li>Iterate with versioned updates that go through review again.</li>
            </ol>
            <p>
              Priority review for publishers is planned as part of paid plans. Exact SLAs will land
              with the first publisher cohort.
            </p>
          </section>

          <section id="install">
            <h2>Install on a server</h2>
            <p>
              Once a package is approved, server owners with a paid plan can install it from the
              library. It appears in the sidebar like any other space, with the same role and
              visibility controls.
            </p>
            <div className="docs__callout docs__callout--muted">
              Want early access as a publisher? Reach out via{' '}
              <a href="https://uppercutlabs.co.uk">Uppercut Labs</a> — we are collecting the first
              builders now.
            </div>
          </section>

          <p className="docs__back">
            <a href="/">
              <ArrowLeftIcon size={18} />
              Back to Saibi
            </a>
          </p>
        </article>
      </main>

      <footer className="marketing__footer wrap docs__footer">
        <Brand />
        <p>A home for people who build.</p>
        <a href="/">Explore Saibi</a>
        <a href="/docs">Docs</a>
        <span>© {new Date().getFullYear()} Saibi</span>
      </footer>
    </div>
  );
}
