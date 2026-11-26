import { ChevronDown, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Category } from '../types.ts';
import { ConvergenceLogo } from './ConvergenceLogo.tsx';

interface PublicHeaderProps {
  headerTitle?: string;
  categories: Category[];
  selectedCategorySlug: string;
  onSelectCategory: (slug: string) => void;
  onNavigateSection: (sectionId: string) => void;
}

export function PublicHeader({
  headerTitle = 'Cluster 4 Convergence',
  categories,
  selectedCategorySlug,
  onSelectCategory,
  onNavigateSection,
}: PublicHeaderProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSectionClick = (sectionId: string) => {
    setMobileOpen(false);
    setDropdownOpen(false);
    onNavigateSection(sectionId);
  };

  const handleCategoryPick = (slug: string) => {
    setDropdownOpen(false);
    setMobileOpen(false);
    onSelectCategory(slug);
    onNavigateSection('featured-uploads');
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E4E0D8] bg-[#F9F8F5]/95 backdrop-blur-sm">
      <div className="grid grid-cols-4 h-1 w-full">
        <div className="bg-[#2563EB]" />
        <div className="bg-[#E11D48]" />
        <div className="bg-[#F59E0B]" />
        <div className="bg-[#16A34A]" />
      </div>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 py-3 sm:px-6 lg:px-8">
        <a
          href="#home"
          onClick={(e) => {
            e.preventDefault();
            handleSectionClick('home');
          }}
          className="inline-flex items-center gap-3 font-display text-base sm:text-lg font-bold tracking-tight text-[#18181B] whitespace-nowrap shrink-0"
        >
          <ConvergenceLogo size="sm" variant="core" className="ring-2 ring-[#2563EB]/20" />
          <span>{headerTitle}</span>
        </a>

        {/* Desktop Navigation */}
        <nav
          aria-label="Primary navigation"
          className="hidden xl:flex items-center gap-5 text-[13px] font-medium text-[#57534E]"
        >
          <a
            href="#home"
            onClick={(e) => {
              e.preventDefault();
              handleSectionClick('home');
            }}
            className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            Home
          </a>
          <a
            href="#featured-uploads"
            onClick={(e) => {
              e.preventDefault();
              handleSectionClick('featured-uploads');
            }}
            className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            Featured Uploads
          </a>
          <a
            href="#top-uploads"
            onClick={(e) => {
              e.preventDefault();
              handleSectionClick('top-uploads');
            }}
            className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            Top Uploads
          </a>

          {/* Dynamic Categories Dropdown */}
          <div
            ref={dropdownRef}
            className="relative"
            onMouseEnter={() => setDropdownOpen(true)}
            onMouseLeave={() => setDropdownOpen(false)}
          >
            <button
              type="button"
              onClick={() => setDropdownOpen((prev) => !prev)}
              aria-expanded={dropdownOpen}
              aria-haspopup="menu"
              className="inline-flex items-center gap-1 py-1 hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
            >
              <span>Categories</span>
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform duration-150 ${
                  dropdownOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {dropdownOpen && (
              <div role="menu" className="absolute left-0 top-full pt-2 w-64 z-50">
                <div className="rounded-xl border border-[#E4E0D8] bg-white p-2 shadow-lg">
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleCategoryPick('all')}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                      selectedCategorySlug === 'all'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'text-[#18181B] hover:bg-[#F2EFE9]'
                    }`}
                  >
                    <span>All Categories</span>
                  </button>
                  <div className="my-1 border-t border-[#F0ECE4]" />
                  <div className="max-h-72 overflow-y-auto space-y-0.5">
                    {categories.map((cat) => (
                      <button
                        key={cat.id}
                        type="button"
                        role="menuitem"
                        onClick={() => handleCategoryPick(cat.slug)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition-colors ${
                          selectedCategorySlug === cat.slug
                            ? 'bg-[#1D4ED8] text-white font-medium'
                            : 'text-[#44403C] hover:bg-[#F2EFE9] hover:text-[#18181B]'
                        }`}
                      >
                        <span className="truncate">{cat.name}</span>
                        <span
                          className={`ml-2 font-mono text-[11px] tabular-nums ${
                            selectedCategorySlug === cat.slug ? 'text-white/80' : 'text-[#78716C]'
                          }`}
                        >
                          {cat.publishedCount ?? 0}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          <a
            href="#adopted-resolutions"
            onClick={(e) => {
              e.preventDefault();
              handleSectionClick('adopted-resolutions');
            }}
            className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            Adopted Resolutions
          </a>
          <a
            href="#deliberation-resolutions"
            onClick={(e) => {
              e.preventDefault();
              handleSectionClick('deliberation-resolutions');
            }}
            className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            Resolutions for Deliberation
          </a>
          <a
            href="#about"
            onClick={(e) => {
              e.preventDefault();
              handleSectionClick('about');
            }}
            className="hover:text-[#1D4ED8] transition-colors whitespace-nowrap shrink-0"
          >
            About
          </a>
        </nav>

        {/* Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleSectionClick('featured-uploads')}
            className="hidden sm:inline-flex items-center rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
          >
            Explore Archive
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E4E0D8] bg-white text-[#18181B] xl:hidden"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="border-t border-[#E4E0D8] bg-white px-4 py-4 xl:hidden max-h-[80vh] overflow-y-auto">
          <div className="flex flex-col space-y-1 text-sm font-medium text-[#18181B]">
            <button
              type="button"
              onClick={() => handleSectionClick('home')}
              className="rounded-lg px-3 py-2.5 text-left hover:bg-[#F2EFE9]"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('featured-uploads')}
              className="rounded-lg px-3 py-2.5 text-left hover:bg-[#F2EFE9]"
            >
              Featured Uploads
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('top-uploads')}
              className="rounded-lg px-3 py-2.5 text-left hover:bg-[#F2EFE9]"
            >
              Top Uploads
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('adopted-resolutions')}
              className="rounded-lg px-3 py-2.5 text-left hover:bg-[#F2EFE9]"
            >
              Adopted Resolutions
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('deliberation-resolutions')}
              className="rounded-lg px-3 py-2.5 text-left hover:bg-[#F2EFE9]"
            >
              Resolutions for Deliberation
            </button>
            <button
              type="button"
              onClick={() => handleSectionClick('about')}
              className="rounded-lg px-3 py-2.5 text-left hover:bg-[#F2EFE9]"
            >
              About
            </button>
          </div>

          <div className="mt-4 border-t border-[#E4E0D8] pt-3">
            <p className="px-3 text-xs font-medium text-[#78716C] mb-2">Categories</p>
            <div className="flex flex-wrap gap-1.5 px-2">
              <button
                type="button"
                onClick={() => handleCategoryPick('all')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                  selectedCategorySlug === 'all'
                    ? 'bg-[#1D4ED8] text-white'
                    : 'bg-[#F2EFE9] text-[#44403C]'
                }`}
              >
                All
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => handleCategoryPick(cat.slug)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                    selectedCategorySlug === cat.slug
                      ? 'bg-[#1D4ED8] text-white'
                      : 'bg-[#F2EFE9] text-[#44403C]'
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
