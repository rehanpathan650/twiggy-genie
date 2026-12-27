export default function Loading() {
  return (
    <div role="status" className="space-y-4 py-12">
      <span className="sr-only">Loading</span>
      {[1, 2, 3].map((i) => (
        <div key={i} className="skeleton" />
      ))}
    </div>
  );
}
