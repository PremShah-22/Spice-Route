import type { AppSection } from '../types/culinary';

interface HeaderProps {
  activeSection: AppSection;
  onNavigate: (section: AppSection) => void;
  stampCount: number;
}

const NAV_ITEMS: { id: AppSection; label: string }[] = [
  { id: 'atlas', label: 'Atlas' },
  { id: 'explorer', label: 'Explorer' },
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'chef', label: 'AI Chef' },
  { id: 'travel', label: 'Travel' },
];

export default function Header({ activeSection, onNavigate, stampCount }: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-[#DED6C8] dark:border-[#26211D] bg-[#F6F2EB]/95 dark:bg-[#110F0E]/95">
      <div className="max-w-[1380px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('atlas')}
          className="font-display text-xl font-semibold tracking-tight text-[#171412] dark:text-[#F4EFE6] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#C85A26] focus-visible:outline-offset-4"
        >
          Spice Route
        </button>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#171412] dark:text-[#F4EFE6]'
                    : 'text-[#6A5F55] dark:text-[#A5988B] hover:text-[#171412] dark:hover:text-[#F4EFE6]'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 right-0 -bottom-[19px] h-[2px] bg-[#C85A26]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('passport')}
            className={`px-4 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeSection === 'passport'
                ? 'bg-[#C85A26] text-white'
                : 'bg-[#171412] text-[#F4EFE6] dark:bg-[#F4EFE6] dark:text-[#171412] hover:bg-[#C85A26] hover:text-white dark:hover:bg-[#C85A26] dark:hover:text-white'
            }`}
          >
            Passport · {stampCount}
          </button>
        </div>
      </div>

      {/* Compact mobile navigation row */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden flex items-center gap-5 px-5 py-2.5 overflow-x-auto border-t border-[#DED6C8]/70 dark:border-[#26211D] text-xs font-medium"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`whitespace-nowrap shrink-0 py-0.5 cursor-pointer ${
                active
                  ? 'text-[#C85A26] dark:text-[#E8834F] underline underline-offset-4'
                  : 'text-[#6A5F55] dark:text-[#A5988B]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
