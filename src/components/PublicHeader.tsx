import { Camera, Menu, X } from 'lucide-react';
import { useState } from 'react';
import type { PublicPage } from '../types.ts';
import { ConvergenceLogo } from './ConvergenceLogo.tsx';

interface PublicHeaderProps {
  headerTitle?: string;
  activePage: PublicPage;
  onNavigatePage: (page: PublicPage) => void;
}

export function PublicHeader({
  headerTitle = 'Cluster 4 Convergence',
  activePage,
  onNavigatePage,
}: PublicHeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handlePageClick = (page: PublicPage) => {
    setMobileOpen(false);
    onNavigatePage(page);
  };

  const navLinkClass = (page: PublicPage) =>
    `py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
      activePage === page
        ? 'border-[#2563EB] text-[#2563EB] font-semibold'
        : 'border-transparent hover:text-[#2563EB]'
    }`;

  const mobileLinkClass = (page: PublicPage) =>
    `rounded-lg px-3 py-2.5 text-left transition-colors ${
      activePage === page
        ? 'bg-[#2563EB]/10 text-[#2563EB] font-semibold'
        : 'hover:bg-[#F2EFE9]'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E0D8] bg-[#F9F8F5]/95 backdrop-blur-sm">
      <div className="grid grid-cols-4 h-1 w-full">
        <div className="bg-[#2563EB]" />
        <div className="bg-[#E11D48]" />
        <div className="bg-[#F59E0B]" />
        <div className="bg-[#16A34A]" />
      </div>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handlePageClick('home');
          }}
          className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0"
        >
          <ConvergenceLogo size="sm" variant="core" className="ring-2 ring-[#2563EB]/20" />
          <span>{headerTitle}</span>
        </a>

        {/* Desktop & Laptop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-3 xl:gap-5 text-xs xl:text-[13px] font-medium text-[#57534E]"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              handlePageClick('home');
            }}
            className={navLinkClass('home')}
          >
            Home
          </a>
          <a
            href="/featured-uploads"
            onClick={(e) => {
              e.preventDefault();
              handlePageClick('featured-uploads');
            }}
            className={navLinkClass('featured-uploads')}
          >
            Featured Uploads
          </a>
          <a
            href="/adopted-resolutions"
            onClick={(e) => {
              e.preventDefault();
              handlePageClick('adopted-resolutions');
            }}
            className={navLinkClass('adopted-resolutions')}
          >
            Adopted Resolutions
          </a>
          <a
            href="/deliberation-resolutions"
            onClick={(e) => {
              e.preventDefault();
              handlePageClick('deliberation-resolutions');
            }}
            className={navLinkClass('deliberation-resolutions')}
          >
            For Deliberation
          </a>
          <a
            href="/program-kit"
            onClick={(e) => {
              e.preventDefault();
              handlePageClick('program-kit');
            }}
            className={navLinkClass('program-kit')}
          >
            Program Kit
          </a>
          <a
            href="/about"
            onClick={(e) => {
              e.preventDefault();
              handlePageClick('about');
            }}
            className={navLinkClass('about')}
          >
            About
          </a>
          <a
            href="/submit"
            onClick={(e) => {
              e.preventDefault();
              handlePageClick('submit');
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activePage === 'submit'
                ? 'bg-[#1D4ED8] text-white'
                : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
            }`}
          >
            <Camera className="h-3.5 w-3.5 shrink-0" />
            <span>Submit Photo</span>
          </a>
        </nav>

        {/* Mobile Hamburger Toggle (shown only below lg/laptop width) */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E4E0D8] bg-white text-[#18181B] lg:hidden shrink-0"
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E4E0D8] bg-white px-4 py-4 lg:hidden max-h-[80vh] overflow-y-auto">
          <div className="flex flex-col space-y-1 text-sm font-medium text-[#18181B]">
            <button
              type="button"
              onClick={() => handlePageClick('home')}
              className={mobileLinkClass('home')}
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handlePageClick('featured-uploads')}
              className={mobileLinkClass('featured-uploads')}
            >
              Featured Uploads
            </button>
            <button
              type="button"
              onClick={() => handlePageClick('adopted-resolutions')}
              className={mobileLinkClass('adopted-resolutions')}
            >
              Adopted Resolutions
            </button>
            <button
              type="button"
              onClick={() => handlePageClick('deliberation-resolutions')}
              className={mobileLinkClass('deliberation-resolutions')}
            >
              Resolutions for Deliberation
            </button>
            <button
              type="button"
              onClick={() => handlePageClick('program-kit')}
              className={mobileLinkClass('program-kit')}
            >
              Reminders &amp; Program Kit
            </button>
            <button
              type="button"
              onClick={() => handlePageClick('about')}
              className={mobileLinkClass('about')}
            >
              About
            </button>
            <button
              type="button"
              onClick={() => handlePageClick('submit')}
              className="mt-2 inline-flex items-center justify-center gap-2 rounded-lg bg-[#2563EB] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
            >
              <Camera className="h-4 w-4" />
              <span>Submit Photo</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
