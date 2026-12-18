import { FaGithub, FaCommentAlt } from 'react-icons/fa';
import { Link } from 'react-router-dom';

const Footer = () => {
  const currentYear = new Date().getFullYear();
  
  return (
    <footer className="border-t border-line mt-8 py-8 bg-ink">
      <div className="container mx-auto px-4">
        <div className="flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="text-center md:text-left">
            <p className="font-display font-semibold text-paper text-lg">
              &copy; {currentYear} Student Notes Hub
            </p>
            <p className="text-sm text-paperdim mt-1">
              Share knowledge, collaborate, and succeed together.
            </p>
          </div>

          <div className="flex items-center gap-4">
            <Link
              to="/feedback"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-md border border-line text-paper hover:border-gold hover:text-gold transition-colors"
            >
              <FaCommentAlt className="text-sm" />
              <span className="font-medium text-sm">Send feedback</span>
            </Link>

            <a
              href="https://github.com/AtulRwt/Student-Notes-Hub"
              target="_blank"
              rel="noopener noreferrer"
              className="text-paperdim hover:text-gold transition-colors p-1"
              aria-label="GitHub"
            >
              <FaGithub className="w-6 h-6" />
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer; 