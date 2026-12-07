import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import Landing from "./pages/Landing";
import Analyze from "./pages/Analyze";

const Analysis = lazy(() => import("./pages/Analysis"));
const Analytics = lazy(() => import("./pages/Analytics"));
const HowItWorks = lazy(() => import("./pages/HowItWorks"));
const Research = lazy(() => import("./pages/Research"));
const Demo = lazy(() => import("./pages/Demo"));
const NotFound = lazy(() => import("./pages/NotFound"));

const Fallback = () => <div className="mx-auto max-w-6xl px-6 py-14"><div className="skeleton h-10 w-64" /><div className="skeleton mt-6 h-64 w-full" /></div>;

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<Fallback />}>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Landing />} />
            <Route path="analyze" element={<Analyze />} />
            <Route path="result" element={<Analysis />} />
            <Route path="analysis" element={<Analysis />} />
            <Route path="analytics" element={<Analytics />} />
            <Route path="how-it-works" element={<HowItWorks />} />
            <Route path="research" element={<Research />} />
            <Route path="demo" element={<Demo />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
