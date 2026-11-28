import { calculatePasswordStrength, getPasswordStrengthColor, getPasswordStrengthLabel } from '@/lib/validation';

interface PasswordStrengthIndicatorProps {
  password: string;
}

export const PasswordStrengthIndicator = ({ password }: PasswordStrengthIndicatorProps) => {
  if (!password) return null;
  
  const strength = calculatePasswordStrength(password);
  const color = getPasswordStrengthColor(strength);
  const label = getPasswordStrengthLabel(strength);
  
  const getWidth = () => {
    switch (strength) {
      case 'weak':
        return 'w-1/3';
      case 'medium':
        return 'w-2/3';
      case 'strong':
        return 'w-full';
    }
  };

  return (
    <div className="space-y-1">
      <div className="h-1.5 w-full bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
        <div 
          className={`h-full ${color} ${getWidth()} transition-all duration-300`}
        />
      </div>
      <p className={`text-xs ${
        strength === 'weak' ? 'text-red-500' : 
        strength === 'medium' ? 'text-yellow-600 dark:text-yellow-500' : 
        'text-green-500'
      }`}>
        Password strength: {label}
      </p>
    </div>
  );
};
