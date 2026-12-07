import { Link } from "react-router-dom";
export default function NotFound() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-24 sm:px-6">
      <h1 className="text-3xl font-semibold">This page does not exist</h1>
      <p className="mt-2 text-muted">The address may be mistyped, or the page has moved.</p>
      <Link to="/" className="mt-6 inline-flex rounded-xl bg-blue px-5 py-3 font-medium text-white">Go to the home page</Link>
    </div>
  );
}
