/** One hundred people, with the yearly figure filled in. Whole numbers only, so nothing is rounded into a picture. */
export function OutOf100({ count }: { count: number }) {
  return (
    <div role="img" aria-label={`${count} out of 100 dots filled in`} className="mt-3 grid w-full max-w-[22rem] grid-cols-20 gap-[5px]">
      {Array.from({ length: 100 }, (_, i) => (
        <span key={i} className={`aspect-square rounded-full ${i < count ? "bg-[#b8475b]" : "bg-primary/14"}`} />
      ))}
    </div>
  );
}
export const wholeNumber = (value: string) => (/^\d+$/.test(value) ? Number(value) : null);
