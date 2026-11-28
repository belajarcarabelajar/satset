interface CharacterCountProps {
  current: number;
  max: number;
}

export const CharacterCount = ({ current, max }: CharacterCountProps) => {
  const isOverLimit = current > max;
  const isNearLimit = current > max * 0.8;
  
  return (
    <span className={`text-xs ${
      isOverLimit ? 'text-destructive' : 
      isNearLimit ? 'text-yellow-600 dark:text-yellow-500' : 
      'text-muted-foreground'
    }`}>
      {current}/{max}
    </span>
  );
};
