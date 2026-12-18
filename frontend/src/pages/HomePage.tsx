import { Link } from 'react-router-dom';
import { FaUpload, FaSearch, FaTag, FaBook, FaComments, FaLink } from 'react-icons/fa';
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
    <div className="w-full">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-20">

        {/* ── Hero: editorial, left-aligned, single orchestrated reveal ── */}
        <div className="relative">
        <section className={`max-w-3xl transition-opacity duration-700 ease-out ${isVisible ? 'opacity-100' : 'opacity-0'}`}>
          <p className="text-sm text-gold mb-4 flex items-center gap-2">
            <span className="inline-block h-2 w-2 rounded-full bg-gold"></span>
            For students, by students
          </p>
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-semibold text-paper leading-[1.08] mb-6">
            Every course, one shared shelf of notes.
          </h1>
          <p className="text-lg text-paperdim max-w-xl leading-relaxed mb-8">
            A calm place to upload, find, and learn from your classmates' best study material —
            organized by subject, searched by tag, and ready whenever exam season hits.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 mb-12">
            <Link
              to="/notes"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-indigo px-6 py-3 font-medium text-ink hover:bg-indigo-light transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo"
            >
              <FaSearch className="text-sm" /> Browse notes
            </Link>
            {isAuthenticated ? (
              <Link
                to="/notes/create"
                className="inline-flex items-center justify-center gap-2 rounded-md border border-line px-6 py-3 font-medium text-paper hover:border-gold hover:text-gold transition-colors"
              >
                <FaUpload className="text-sm" /> Upload a note
              </Link>
            ) : (
              <Link
                to="/register"
                className="inline-flex items-center justify-center gap-2 rounded-md border border-line px-6 py-3 font-medium text-paper hover:border-gold hover:text-gold transition-colors"
              >
                Create an account
              </Link>
            )}
          </div>

          {/* Stats as a ruled ledger */}
          <div className="grid grid-cols-3 gap-6 max-w-md pt-6 border-t border-line">
            {[
              { value: stats.resources, label: 'Shared resources' },
              { value: stats.users, label: 'Active students' },
              { value: stats.subjects, label: 'Subject areas' }
            ].map(s => (
              <div key={s.label}>
                <div className="font-display text-3xl sm:text-4xl font-semibold text-gold tabular-nums">{s.value}</div>
                <div className="text-xs sm:text-sm text-paperdim mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Interactive dot sphere fills the empty right side ── */}
        <div className="hidden lg:block absolute top-1/2 -translate-y-1/2 right-0 w-[46%] h-[460px]">
          <div
            className="absolute inset-0"
            style={{
              background:
                'radial-gradient(closest-side, rgba(127, 139, 232, 0.12), transparent 70%)',
            }}
          />
          <DotsSphere className="absolute inset-0 w-full h-full touch-none cursor-crosshair" />
        </div>
        </div>

        {/* ── How it works: a true sequence, so numbering earns its place ── */}
        <section className="mt-24 lg:mt-32">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-paper mb-4">How it works</h2>
          <div className="rule mb-10 max-w-xs"></div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
            {steps.map((step, i) => (
              <div key={step.title}>
                <div className="flex items-center gap-4 mb-4">
                  <span className="font-display text-4xl font-semibold text-gold/80 tabular-nums">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <step.icon className="text-2xl text-indigo" />
                </div>
                <h3 className="font-display text-xl font-semibold text-paper mb-2">{step.title}</h3>
                <p className="text-paperdim leading-relaxed">{step.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Benefits ── */}
        <section className="mt-24 lg:mt-32">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-paper mb-4">Why students use it</h2>
          <div className="rule mb-10 max-w-xs"></div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {benefits.map(b => (
              <div key={b.title} className="border border-line rounded-lg p-6 bg-ink-light transition-colors hover:border-gold/60">
                <b.icon className="text-2xl text-gold mb-4" />
                <h3 className="font-semibold text-paper mb-2">{b.title}</h3>
                <p className="text-sm text-paperdim leading-relaxed">{b.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* ── Platform analytics (real data) ── */}
        <section className="mt-24 lg:mt-32">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-paper mb-4">Platform in motion</h2>
          <div className="rule mb-10 max-w-xs"></div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 border border-line rounded-lg p-6 bg-ink-light">
              <UserEngagementChart />
            </div>
            <div className="border border-line rounded-lg p-6 bg-ink-light">
              <OnlineUsersCounter />
            </div>
          </div>
        </section>

        {/* ── CTA ── */}
        <section className="mt-24 lg:mt-32 border-t border-line pt-14 pb-6 text-center">
          <h2 className="font-display text-3xl sm:text-4xl font-semibold text-paper mb-4">Ready when you are</h2>
          <p className="text-paperdim max-w-xl mx-auto mb-8 leading-relaxed">
            Join the cohort sharing and learning from each other's notes. Upload your first one,
            or start browsing what's already on the shelf.
          </p>
          <Link
            to={isAuthenticated ? '/notes/create' : '/register'}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-indigo px-8 py-3 font-medium text-ink hover:bg-indigo-light transition-colors"
          >
            {isAuthenticated ? 'Upload your first note' : 'Create an account'}
          </Link>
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
