import { useState } from 'react';
import {
  Button,
  Card,
  CardBody,
  CardFooter,
  CardHeader,
  StatusBanner,
} from './ui';
import RegistrationModal from './RegistrationModal.jsx';
import SignInModal from './SignInModal.jsx';
import CommunityDirectory from './CommunityDirectory.jsx';
import ExploreOpportunities from './ExploreOpportunities.jsx';

const NAV_LINKS = [
  { label: 'Home', href: '#home' },
  { label: 'About', href: '#about' },
  { label: 'Opportunities', href: '#opportunities' },
  { label: 'How it Works', href: '#how-it-works' },
  { label: 'Contact', href: '#contact' },
];

const STEPS = [
  {
    number: '1',
    title: 'Create your profile',
    description:
      'Share your skills, availability, and the causes you care about in under two minutes.',
  },
  {
    number: '2',
    title: 'Discover local needs',
    description:
      'Browse verified community opportunities near you — from tutoring to food drives and elder care.',
  },
  {
    number: '3',
    title: 'Step in and make an impact',
    description:
      'Join a session, coordinate smoothly with organizers, and track the hours you give back.',
  },
];

const BENEFITS = [
  {
    icon: '🤝',
    title: 'Stronger neighborhoods',
    description:
      'Connect neighbors, students, and local nonprofits around shared goals that improve daily life.',
  },
  {
    icon: '✅',
    title: 'Trusted & verified listings',
    description:
      'Every opportunity includes clear expectations, time commitments, and organizer contact details.',
  },
  {
    icon: '⏱️',
    title: 'Flexible participation',
    description:
      'Choose one-hour check-ins, weekend drives, or ongoing roles that fit comfortably around your schedule.',
  },
];

const OPPORTUNITIES = [
  {
    id: 'food-drive',
    category: 'Food Support',
    title: 'Weekend Community Pantry Sorting',
    location: 'Central Community Hall',
    schedule: 'Saturday · 9:00 AM – 12:00 PM',
    description:
      'Help pack fresh produce and essential groceries for 80+ local families each week.',
  },
  {
    id: 'tutoring',
    category: 'Education',
    title: 'After-School Reading Mentor',
    location: 'City Public Library',
    schedule: 'Tue & Thu · 4:00 PM – 5:30 PM',
    description:
      'Read alongside primary-school learners and build confidence in a warm, welcoming space.',
  },
  {
    id: 'elder-care',
    category: 'Care & Companionship',
    title: 'Senior Tech & Coffee Morning',
    location: 'Greenview Senior Center',
    schedule: 'Sunday · 10:30 AM – 12:00 PM',
    description:
      'Assist older adults with phones, video calls, and online safety over a friendly cup of tea.',
  },
];

const TESTIMONIALS = [
  {
    quote:
      'Finding a weekend opportunity close to home used to take hours. Here I signed up in minutes and met the kindest group of neighbors.',
    name: 'Ananya Sharma',
    role: 'Volunteer · Food Support',
  },
  {
    quote:
      'Our pantry coordinates twice as many volunteers now, and every new helper arrives knowing exactly what to expect.',
    name: 'David Mathew',
    role: 'Coordinator · Central Community Hall',
  },
  {
    quote:
      'Spending an hour each Sunday helping seniors stay connected with their families has become the best part of my week.',
    name: 'Priya Nair',
    role: 'Mentor · Senior Tech Morning',
  },
];

export default function LandingPage({ serverStatus, onSignedIn }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [getStartedOpen, setGetStartedOpen] = useState(false);
  const [signInOpen, setSignInOpen] = useState(false);
  const [selectedOpportunity, setSelectedOpportunity] = useState(null);
  const [bannerMessage, setBannerMessage] = useState('');

  function openJoinModal(opportunity = null) {
    setSelectedOpportunity(opportunity);
    setGetStartedOpen(true);
  }

  function handleRegistrationSuccess(user) {
    const roleLabel = user.role === 'caregiver' ? 'caregiver' : 'parent';
    setBannerMessage(
      `Welcome, ${user.fullName}! Your ${roleLabel} account (${user.email}) is registered in ${user.neighbourhood}. You can now sign in.`
    );
  }

  return (
    <div className="lp-shell">
      {/* Top Navigation Bar */}
      <header className="lp-nav">
        <div className="lp-container lp-nav__inner">
          <a className="lp-brand" href="#home">
            <span className="lp-brand__mark" aria-hidden="true">
              ♥
            </span>
            <span>CareConnect</span>
          </a>

          <nav aria-label="Primary navigation">
            <ul className="lp-nav__links">
              {NAV_LINKS.map((link) => (
                <li key={link.href}>
                  <a href={link.href}>{link.label}</a>
                </li>
              ))}
            </ul>
          </nav>

          <div className="lp-nav__actions">
            <Button variant="ghost" size="sm" onClick={() => setSignInOpen(true)}>
              Sign In
            </Button>
            <Button variant="secondary" size="sm" onClick={() => openJoinModal()}>
              Get Started
            </Button>
          </div>

          <Button
            variant="ghost"
            size="sm"
            className="lp-nav__toggle"
            aria-expanded={menuOpen}
            aria-label="Toggle navigation menu"
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            {menuOpen ? '✕' : '☰'}
          </Button>
        </div>

        {menuOpen && (
          <nav className="lp-nav__mobile" aria-label="Mobile navigation">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </a>
            ))}
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                setMenuOpen(false);
                setSignInOpen(true);
              }}
            >
              Sign In
            </Button>
            <Button
              variant="primary"
              fullWidth
              onClick={() => {
                setMenuOpen(false);
                openJoinModal();
              }}
            >
              Get Started
            </Button>
          </nav>
        )}
      </header>

      <main>
        {bannerMessage && (
          <div className="lp-container" style={{ paddingTop: '1rem' }}>
            <StatusBanner
              tone="success"
              onDismiss={() => setBannerMessage('')}
            >
              {bannerMessage}
            </StatusBanner>
          </div>
        )}

        {/* Welcoming Hero Banner */}
        <section className="lp-hero" id="home">
          <div className="lp-container lp-hero__inner">
            <div>
              <div className="lp-hero__eyebrow">
                <span className="ds-badge ds-badge--success">
                  Community Care &amp; Volunteering
                </span>
              </div>
              <h1 className="lp-hero__title">Together, we care.</h1>
              <p className="lp-hero__lead">
                Connect with neighbors, lend a hand where it matters most, and
                turn small moments of kindness into lasting community support.
              </p>
              <div className="lp-hero__cta">
                <Button
                  variant="primary"
                  size="lg"
                  onClick={() => openJoinModal()}
                >
                  Get Started
                </Button>
                <a
                  href="#opportunities"
                  className="ds-btn ds-btn--secondary ds-btn--lg"
                  style={{ textDecoration: 'none' }}
                >
                  Browse Listings
                </a>
              </div>
              <div className="lp-hero__stats">
                <div>
                  <span className="lp-hero__stat-value">1,200+</span>
                  <span className="lp-hero__stat-label">Active volunteers</span>
                </div>
                <div>
                  <span className="lp-hero__stat-value">85+</span>
                  <span className="lp-hero__stat-label">Local partners</span>
                </div>
                <div>
                  <span className="lp-hero__stat-value">4,800</span>
                  <span className="lp-hero__stat-label">Hours shared</span>
                </div>
              </div>
            </div>

            <div className="lp-hero__panel">
              <Card>
                <CardHeader>
                  <strong>This week in your neighborhood</strong>
                  <span
                    className={`ds-badge ${
                      serverStatus === 'online'
                        ? 'ds-badge--success'
                        : 'ds-badge--info'
                    }`}
                  >
                    {serverStatus === 'online' ? 'Live' : 'Community Hub'}
                  </span>
                </CardHeader>
                <CardBody>
                  <p className="ds-subtitle">
                    Three welcoming opportunities are open right now for first-time
                    and returning volunteers.
                  </p>
                  <div className="ds-row">
                    <span className="ds-badge ds-badge--info">Food Support</span>
                    <span className="ds-badge ds-badge--info">Education</span>
                    <span className="ds-badge ds-badge--info">Elder Care</span>
                  </div>
                </CardBody>
                <CardFooter>
                  <a
                    href="#opportunities"
                    className="ds-btn ds-btn--ghost ds-btn--sm"
                    style={{ textDecoration: 'none' }}
                  >
                    View all →
                  </a>
                </CardFooter>
              </Card>
            </div>
          </div>
        </section>

        {/* Community Benefits / About */}
        <section className="lp-section" id="about">
          <div className="lp-container">
            <div className="lp-section__head">
              <h2 className="lp-section__title">Why CareConnect?</h2>
              <p className="lp-section__subtitle">
                Built to make helping others simple, trustworthy, and rewarding
                for everyone involved.
              </p>
            </div>
            <div className="lp-grid-3">
              {BENEFITS.map((benefit) => (
                <Card key={benefit.title} interactive>
                  <CardBody>
                    <span className="lp-icon-box" aria-hidden="true">
                      {benefit.icon}
                    </span>
                    <h3 className="ds-section-title">{benefit.title}</h3>
                    <p className="ds-subtitle">{benefit.description}</p>
                  </CardBody>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Opportunities Preview */}
        <section className="lp-section lp-section--alt" id="opportunities">
          <div className="lp-container">
            <div className="lp-section__head">
              <h2 className="lp-section__title">Explore Opportunities</h2>
              <p className="lp-section__subtitle">
                Browse childcare requests from parents by date, location, and
                status. Sign in as a caregiver to respond.
              </p>
            </div>
            <ExploreOpportunities
              onPromptSignIn={() => setSignInOpen(true)}
            />
          </div>
        </section>

        {/* Step-by-Step: How it Works */}
        <section className="lp-section" id="how-it-works">
          <div className="lp-container">
            <div className="lp-section__head">
              <h2 className="lp-section__title">How it Works</h2>
              <p className="lp-section__subtitle">
                Getting involved takes only three simple steps.
              </p>
            </div>
            <div className="lp-grid-3">
              {STEPS.map((step) => (
                <Card key={step.number}>
                  <CardBody>
                    <span className="lp-step-num">{step.number}</span>
                    <h3 className="ds-section-title">{step.title}</h3>
                    <p className="ds-subtitle">{step.description}</p>
                  </CardBody>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Community Directory */}
        <section className="lp-section" id="directory">
          <div className="lp-container">
            <div className="lp-section__head">
              <h2 className="lp-section__title">Community Directory</h2>
              <p className="lp-section__subtitle">
                Meet registered parents and caregivers in your area. Private
                contact details stay hidden until you connect.
              </p>
            </div>
            <CommunityDirectory compact />
          </div>
        </section>

        {/* Testimonials */}
        <section className="lp-section lp-section--alt">
          <div className="lp-container">
            <div className="lp-section__head">
              <h2 className="lp-section__title">Voices from our community</h2>
              <p className="lp-section__subtitle">
                Hear how neighbors and local organizers are making a difference
                together.
              </p>
            </div>
            <div className="lp-grid-3">
              {TESTIMONIALS.map((item) => (
                <Card key={item.name}>
                  <CardBody>
                    <p className="lp-quote">“{item.quote}”</p>
                    <div className="lp-author">
                      <span className="lp-author__name">{item.name}</span>
                      <span className="lp-author__role">{item.role}</span>
                    </div>
                  </CardBody>
                </Card>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* Footer with Contact Details */}
      <footer className="lp-footer" id="contact">
        <div className="lp-container">
          <div className="lp-footer__grid">
            <div>
              <a
                className="lp-brand"
                href="#home"
                style={{ marginBottom: '0.75rem', display: 'inline-flex' }}
              >
                <span className="lp-brand__mark" aria-hidden="true">
                  ♥
                </span>
                <span>CareConnect</span>
              </a>
              <p className="ds-subtitle" style={{ maxWidth: '38ch' }}>
                Together, we care. Connecting local volunteers with meaningful
                ways to support families, students, and older adults.
              </p>
            </div>

            <div>
              <h3 className="lp-footer__heading">Explore</h3>
              <ul className="lp-footer__list">
                {NAV_LINKS.map((link) => (
                  <li key={link.href}>
                    <a href={link.href}>{link.label}</a>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="lp-footer__heading">Contact Details</h3>
              <ul className="lp-footer__list">
                <li>
                  Email:{' '}
                  <a href="mailto:hello@careconnect.org">
                    hello@careconnect.org
                  </a>
                </li>
                <li>
                  Phone: <a href="tel:+919876543210">+91 98765 43210</a>
                </li>
                <li>Address: 24 Community Lane, Civic Center</li>
                <li>Hours: Mon – Sat, 9:00 AM – 6:00 PM</li>
              </ul>
            </div>
          </div>

          <div className="lp-footer__bottom">
            <span>© {new Date().getFullYear()} CareConnect. All rights reserved.</span>
            <span>Built with care for local communities.</span>
          </div>
        </div>
      </footer>

      {/* Registration Modal */}
      <RegistrationModal
        open={getStartedOpen}
        onClose={() => setGetStartedOpen(false)}
        onSuccess={handleRegistrationSuccess}
        opportunityTitle={selectedOpportunity?.title}
      />

      {/* Sign In & Password Reset Modal */}
      <SignInModal
        open={signInOpen}
        onClose={() => setSignInOpen(false)}
        onSignedIn={onSignedIn}
      />
    </div>
  );
}
