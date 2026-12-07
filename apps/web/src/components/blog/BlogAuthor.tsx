import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

interface BlogAuthorProps {
  name: string;
  size?: 'sm' | 'md';
}

/** Author name with an initial in place of an avatar picture. */
export function BlogAuthor({ name, size = 'sm' }: BlogAuthorProps) {
  return (
    <span className="flex items-center gap-2">
      <Avatar className={size === 'sm' ? 'h-5 w-5' : 'h-6 w-6'}>
        <AvatarFallback className={cn(size === 'sm' ? 'text-[10px]' : 'text-xs')}>
          {name.charAt(0) || '?'}
        </AvatarFallback>
      </Avatar>
      <span>{name}</span>
    </span>
  );
}
