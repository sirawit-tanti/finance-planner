interface Props {
  title: string;
  step: string;
}

export function PlaceholderPage({ title, step }: Props) {
  return (
    <div className="mx-auto max-w-3xl space-y-2">
      <h1 className="text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        หน้านี้จะพัฒนาในขั้น {step}
      </p>
    </div>
  );
}
