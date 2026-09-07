import './setup-guide.css';

/** The actual starter structure created by create_server, explained before committing. */
export function CommunitySetupGuide() {
  return <section className="setup-guide" aria-label="Your starting community">
    <strong>Your starting community</strong>
    <p>Describe your product and who it is for above. Members will see that introduction on Home.</p>
    <ol>
      <li><b>Home</b><span>A welcome, personal catch-up and the next gathering.</span></li>
      <li><b>Updates</b><span>Share releases and explain why they matter.</span></li>
      <li><b>General</b><span>Meet members, share code and start conversations.</span></li>
    </ol>
    <small>Start here. Rename spaces and add support, repositories or gatherings from inside your community.</small>
  </section>;
}
