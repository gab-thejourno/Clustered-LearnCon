interface ConvergenceLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  variant?: 'core' | 'seal';
  className?: string;
}

const LOGO_PATH = '/assets/aistudio/image_bc14d525.png';

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg' | 'xl' | '2xl', string> = {
  sm: 'h-9 w-9',
  md: 'h-12 w-12',
  lg: 'h-20 w-20',
  xl: 'h-32 w-32',
  '2xl': 'h-44 w-44 sm:h-52 sm:w-52',
};

export function ConvergenceLogo({
  size = 'sm',
  variant = 'core',
  className = '',
}: ConvergenceLogoProps) {
  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-[#E4E0D8] ${SIZE_CLASSES[size]} ${className}`}
    >
      <img
        src={LOGO_PATH}
        alt="Learners' Convergence Philippines Core Emblem"
        className={`h-full w-full object-cover ${
          variant === 'core' ? 'scale-[1.72]' : 'scale-100'
        }`}
      />
    </div>
  );
}
