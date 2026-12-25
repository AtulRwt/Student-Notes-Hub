import { Link } from 'react-router-dom';
import { FaUpload, FaSearch, FaTag, FaBook, FaComments, FaLink, FaArrowRight, FaCheck } from 'react-icons/fa';
import { useAuthStore } from '../store/authStore';
import { useEffect, useState } from 'react';
import { useNotesStore } from '../store/notesStore';
import { useTagsStore } from '../store/tagsStore';
import { useAnalyticsStore } from '../store/analyticsStore';
import UserEngagementChart from '../components/dashboard/UserEngagementChart';
import OnlineUsersCounter from '../components/dashboard/OnlineUsersCounter';
import DotsSphere from '../components/ui/DotsSphere';

const HomePage = () => {
  const { isAuthenticated, user } = useAuthStore();
  const { notes, fetchNotes } = useNotesStore();
  const { tags, fetchTags } = useTagsStore();
  const { engagement, fetchEngagementData, trackUserAction } = useAnalyticsStore();
  const [isVisible, setIsVisible] = useState(false);
  const [stats, setStats] = useState({
    resources: 0,
    users: 0,
    subjects: 0
  });

  useEffect(() => {
    setIsVisible(true);
    fetchNotes();
    fetchTags();
    fetchEngagementData();

    if (user) {
      trackUserAction('Viewing home page');
    }
  }, [fetchNotes, fetchTags, fetchEngagementData, trackUserAction, user]);

  // Update statistics when data is loaded
  useEffect(() => {
    if (engagement) {
      setStats({
        resources: engagement.totalNotes,
        users: engagement.totalUsers,
        subjects: Object.keys(engagement.resourceTypeDistribution).length
      });
    } else if (notes.length > 0) {
      const uniqueUsers = new Set(notes.map(note => note.userId)).size;
      setStats({
        resources: notes.length,
        users: uniqueUsers,
        subjects: tags.length
      });
    }
  }, [notes, tags, engagement]);

  const steps = [
    {
      icon: FaUpload,
      title: 'Upload notes',
      body: 'Share PDFs, study guides, past exams, or links with your class in a few clicks.'
    },
    {
      icon: FaTag,
      title: 'Organize by subject',
      body: 'Categorize content by semester and tags so the right material is easy to find.'
    },
    {
      icon: FaBook,
      title: 'Learn, then collaborate',
      body: 'Read, discuss, and save resources — and meet peers in study groups and chat.'
    }
  ];

  const benefits = [
    { icon: FaSearch, title: 'Save time', body: 'Find organized materials instead of digging through group chats and inboxes.' },
    { icon: FaComments, title: 'Discuss', body: 'Comment on notes and talk through tough material with classmates.' },
    { icon: FaBook, title: 'Understand more', body: 'Access a broader set of quality notes to fill gaps in your own.' },
    { icon: FaLink, title: 'Build your reputation', body: 'Be the person whose shared resources the whole cohort counts on.' }
  ];

  const faqs = [
    { q: 'What can I share?', a: 'Lecture notes, study guides, assignment samples, article summaries, and external resource links.' },
    { q: 'Is my content private?', a: 'You choose public or registered-only visibility. Fully private sharing is on the roadmap.' },
    { q: 'How do I organize my materials?', a: 'Add tags, choose a subject and semester, and write a clear title and description.' },
    { q: 'Can I update or remove notes?', a: 'Yes — edit or delete your uploads at any time from your profile.' }
  ];

  return (
    <div className="w-full overflow-x-hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-20">

        {/* ── Hero ── */}
        <div className="relative min-h-[460px] md:min-h-[680px] flex items-center">
          <div className="pointer-events-none absolute -left-32 -top-24 h-72 w-72 rounded-full bg-indigo/10 blur-3xl" />
          <div className="pointer-events-none absolute right-0 top-0 h-96 w-96 rounded-full bg-gold/10 blur-3xl" />

          <section className={`relative z-10 max-w-2xl transition-all duration-700 ease-out ${isVisible ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'}`}>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-gold/30 bg-gold/5 px-3 py-1.5 text-xs font-medium uppercase tracking-[0.2em] text-gold">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-gold shadow-[0_0_10px_rgba(212,178,106,0.8)]" />
              For students, by students
            </p>
            <h1 className="font-display text-4xl font-semibold leading-[1.06] tracking-tight text-paper sm:text-5xl xl:text-6xl">
              Your best notes deserve a <span className="home-hero-gradient bg-gradient-to-r from-gold-light via-paper to-indigo-light bg-clip-text text-transparent">better home.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-relaxed text-paperdim sm:text-lg">
              A calm, organized place to share what you know, discover what you need, and learn alongside your classmates.
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link to="/notes" className="group inline-flex items-center justify-center gap-2 rounded-lg bg-indigo px-6 py-3.5 font-medium text-ink shadow-[0_10px_30px_rgba(127,139,232,0.2)] transition-all hover:-translate-y-0.5 hover:bg-indigo-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo">
                <FaSearch className="text-sm" /> Browse notes <FaArrowRight className="text-xs transition-transform group-hover:translate-x-1" />
              </Link>
              {isAuthenticated ? (
                <Link to="/notes/create" className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-ink-light/50 px-6 py-3.5 font-medium text-paper transition-all hover:-translate-y-0.5 hover:border-gold hover:text-gold">
                  <FaUpload className="text-sm" /> Upload a note
                </Link>
              ) : (
                <Link to="/register" className="inline-flex items-center justify-center gap-2 rounded-lg border border-line bg-ink-light/50 px-6 py-3.5 font-medium text-paper transition-all hover:-translate-y-0.5 hover:border-gold hover:text-gold">
                  Create an account <FaArrowRight className="text-xs" />
                </Link>
              )}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-paperdim">
              {['No clutter', 'Built for collaboration', 'Always free to browse'].map(item => (
                <span key={item} className="inline-flex items-center gap-2"><FaCheck className="text-xs text-gold" /> {item}</span>
              ))}
            </div>

            {/* Stats strip */}
            <div className="mt-10 grid w-full max-w-lg grid-cols-3 divide-x divide-line border-y border-line py-5">
              {[
                { value: stats.resources, label: 'Shared resources' },
                { value: stats.users, label: 'Active students' },
                { value: stats.subjects, label: 'Subject areas' }
              ].map(s => <div key={s.label} className="px-4 first:pl-0"><div className="font-display text-2xl font-semibold text-gold tabular-nums sm:text-3xl">{s.value}</div><div className="mt-1 text-xs text-paperdim">{s.label}</div></div>)}
            </div>
          </section>

          {/* ── Interactive dot sphere (big overlappable layer, uncropped) ── */}
          <div className="pointer-events-none absolute -right-16 top-1/2 -translate-y-1/2 hidden md:flex h-[760px] w-[760px] items-center justify-center z-0">
            <div className="absolute inset-0" style={{ background: 'radial-gradient(closest-side at 50% 48%, rgba(127, 139, 232, 0.18), rgba(212, 178, 106, 0.08) 55%, transparent 78%)' }} />
            <DotsSphere className="pointer-events-auto relative h-full w-full touch-none cursor-crosshair" />
            <div className="pointer-events-none absolute bottom-20 right-20 rounded-xl border border-line/80 bg-ink/80 px-4 py-3 shadow-2xl backdrop-blur-md">
              <p className="text-[10px] uppercase tracking-[0.18em] text-paperdim">The shared shelf</p>
              <p className="mt-1 font-display text-sm text-paper">Knowledge feels better together.</p>
            </div>
          </div>
        </div>

        {/* ── How it works: a true sequence, so numbering earns its place ── */}
        <section className="mt-24 lg:mt-32">
          <div className="mb-10 flex items-end justify-between gap-6">
            <div><p className="mb-3 text-xs font-medium uppercase tracking-[0.2em] text-gold">A simpler workflow</p><h2 className="font-display text-3xl font-semibold text-paper sm:text-4xl">How it works</h2></div>
            <div className="rule mb-2 hidden w-1/3 sm:block" />
          </div>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {steps.map((step, i) => (
              <div key={step.title} className="group rounded-2xl border border-line/80 bg-ink-light/50 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-gold/50 hover:bg-ink-light">
                <div className="mb-10 flex items-center justify-between"><span className="font-display text-4xl font-semibold text-gold/80 tabular-nums">{String(i + 1).padStart(2, '0')}</span><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo/10 text-indigo transition-colors group-hover:bg-indigo group-hover:text-ink"><step.icon className="text-lg" /></span></div>
                <h3 className="mb-2 font-display text-xl font-semibold text-paper">{step.title}</h3>
                <p className="leading-relaxed text-paperdim">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Benefits ── */}
        <section className="mt-24 lg:mt-32">
          <div className="mb-10 flex items-end justify-between gap-6"><div><p className="mb-3 text-xs font-medium uppercase tracking-[0.2em] text-indigo-light">Made for the whole cohort</p><h2 className="font-display text-3xl font-semibold text-paper sm:text-4xl">Why students use it</h2></div><div className="rule mb-2 hidden w-1/3 sm:block" /></div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {benefits.map(b => <div key={b.title} className="rounded-2xl border border-line/80 bg-ink-light/40 p-6 transition-all duration-300 hover:-translate-y-1 hover:border-indigo/60 hover:bg-ink-light"><b.icon className="mb-10 text-2xl text-gold" /><h3 className="mb-2 font-display text-lg font-semibold text-paper">{b.title}</h3><p className="text-sm leading-relaxed text-paperdim">{b.body}</p></div>)}
          </div>
        </section>

        {/* ── Platform analytics (real data) ── */}
        <section className="mt-24 lg:mt-32">
          <div className="mb-10 flex items-end justify-between gap-6"><div><p className="mb-3 text-xs font-medium uppercase tracking-[0.2em] text-gold">Growing together</p><h2 className="font-display text-3xl font-semibold text-paper sm:text-4xl">Platform in motion</h2></div><div className="rule mb-2 hidden w-1/3 sm:block" /></div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3"><div className="rounded-2xl border border-line/80 bg-ink-light p-6 lg:col-span-2"><UserEngagementChart /></div><div className="rounded-2xl border border-line/80 bg-ink-light p-6"><OnlineUsersCounter /></div></div>
        </section>

        {/* ── CTA ── */}
        <section className="relative mt-24 overflow-hidden rounded-3xl border border-line/80 bg-gradient-to-br from-ink-light via-ink-light to-indigo/10 px-6 py-16 text-center sm:px-10 lg:mt-32">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-gold/10 blur-3xl" />
          <div className="relative"><p className="mb-3 text-xs font-medium uppercase tracking-[0.2em] text-gold">Your next study session starts here</p><h2 className="font-display text-3xl font-semibold text-paper sm:text-4xl">Ready when you are</h2><p className="mx-auto mb-8 mt-4 max-w-xl leading-relaxed text-paperdim">Join the cohort sharing and learning from each other's notes. Upload your first one, or start browsing what's already on the shelf.</p><Link to={isAuthenticated ? '/notes/create' : '/register'} className="group inline-flex items-center justify-center gap-2 rounded-lg bg-indigo px-8 py-3.5 font-medium text-ink shadow-[0_10px_30px_rgba(127,139,232,0.2)] transition-all hover:-translate-y-0.5 hover:bg-indigo-light">{isAuthenticated ? 'Upload your first note' : 'Create an account'} <FaArrowRight className="text-xs transition-transform group-hover:translate-x-1" /></Link></div>
        </section>

        {/* ── FAQ ── */}
        <section className="mt-20">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-paper mb-8">Questions, answered</h2>
          <div className="divide-y divide-line border-y border-line">
            {faqs.map(f => (
              <div key={f.q} className="py-5">
                <h3 className="font-medium text-paper mb-1">{f.q}</h3>
                <p className="text-paperdim leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </section>

      </div>
    </div>
  );
};

export default HomePage;
