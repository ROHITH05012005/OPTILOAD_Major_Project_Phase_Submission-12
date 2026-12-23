import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import {
  Truck,
  Box,
  ArrowRight,
  ChevronRight,
  Sparkles,
  CheckCircle2,
  Map,
  Plane,
  Anchor,
  Shield,
  Zap,
  PackageCheck,
  TrendingUp,
  Navigation,
  UserCheck
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { GuestEstimator } from '../components/GuestEstimator';
import { SpotlightCard } from '../components/SpotlightCard';

export const Dashboard: React.FC = () => {
  const { isLoggedIn, userRole, username, showAuthModal } = useAuth();
  const navigate = useNavigate();
  const isNative = Capacitor.isNativePlatform();

  const handleProClick = (path: string) => {
    if (isLoggedIn) {
      navigate(path);
    } else {
      showAuthModal();
    }
  };

  const scrollToEstimator = () => {
    document.getElementById('guest-estimator-section')?.scrollIntoView({ behavior: 'smooth' });
  };

  if (isNative) {
    return (
      <div className="w-full space-y-5 py-1 text-slate-900 dark:text-slate-100">
        {/* Native Android Status & Role Launcher Card */}
        <div className="rounded-2xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 border border-slate-800 p-4 text-white shadow-lg">
          <div className="flex items-center justify-between gap-3">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-brand-300">
                OptiLoad Mobile • Road • Air • Sea
              </span>
              <h1 className="text-lg font-extrabold tracking-tight mt-0.5">
                {isLoggedIn ? `Welcome, ${username || userRole}` : 'Welcome to OptiLoad 3D'}
              </h1>
              <p className="text-xs text-slate-300 mt-0.5">
                {isLoggedIn
                  ? 'Select a quick action below or use the bottom tabs.'
                  : 'Sign in with your role to book, track, or drive — or test cargo fit below.'}
              </p>
            </div>
            {!isLoggedIn && (
              <button
                onClick={showAuthModal}
                className="shrink-0 bg-brand-600 hover:bg-brand-500 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl shadow-md active:scale-95 transition flex items-center gap-1.5"
              >
                <UserCheck className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>

        {/* Native Android App Quick-Action Grid */}
        <div className="grid grid-cols-2 gap-3">
          {userRole === 'admin' ? (
            <>
              <button
                onClick={() => navigate('/admin')}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left shadow-xs active:scale-[0.98] transition flex flex-col gap-2"
              >
                <div className="w-9 h-9 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Command Center</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Approve &amp; assign fleet</p>
                </div>
              </button>
              <button
                onClick={() => navigate('/optimizer')}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left shadow-xs active:scale-[0.98] transition flex flex-col gap-2"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Box className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">3D Load Planner</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Truck, Air &amp; Sea 3D</p>
                </div>
              </button>
              <button
                onClick={() => navigate('/route')}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left shadow-xs active:scale-[0.98] transition flex flex-col gap-2"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Map className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Route Planner</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Multi-stop highway &amp; sea</p>
                </div>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => handleProClick('/book')}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left shadow-xs active:scale-[0.98] transition flex flex-col gap-2"
              >
                <div className="w-9 h-9 rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                  <PackageCheck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Book Freight</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Road, Air &amp; Sea + AI ETA</p>
                </div>
              </button>

              <button
                onClick={() => handleProClick('/track')}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left shadow-xs active:scale-[0.98] transition flex flex-col gap-2"
              >
                <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                  <Navigation className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Track Orders</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Live milestones &amp; driver</p>
                </div>
              </button>

              <button
                onClick={() => handleProClick('/driver')}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left shadow-xs active:scale-[0.98] transition flex flex-col gap-2"
              >
                <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-900 dark:text-white">Driver GPS</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">Dispatch jobs &amp; telemetry</p>
                </div>
              </button>
            </>
          )}

          <button
            onClick={scrollToEstimator}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 text-left shadow-xs active:scale-[0.98] transition flex flex-col gap-2"
          >
            <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 dark:text-purple-400 flex items-center justify-center">
              <Box className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">3D Fit Calc</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Instant truck space check</p>
            </div>
          </button>
        </div>

        {/* Compact Mobile Space Estimator */}
        <section id="guest-estimator-section" className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Quick 3D Cargo Fit Check</h2>
            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full">
              Offline Ready
            </span>
          </div>
          <GuestEstimator />
        </section>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl mx-auto space-y-8 py-2 text-slate-900 dark:text-slate-100">
      {/* 1. Modern Ambient Hero Banner (21st.dev Ambient Grid + Role-Aware CTAs) */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 border border-slate-800 p-7 sm:p-10 text-white shadow-2xl">
        {/* Ambient radial dot grid */}
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(circle, rgba(129,140,248,0.6) 1px, transparent 1px)',
            backgroundSize: '26px 26px',
          }}
        />
        <div className="absolute top-0 right-0 -mt-8 -mr-8 w-80 h-80 bg-brand-500/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/3 -mb-10 w-60 h-60 bg-purple-500/20 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10 max-w-3xl space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-brand-300 border border-white/15 backdrop-blur-md">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
            <span>OptiLoad India • AI Multi-Modal Freight &amp; 3D Load Platform</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black tracking-tight leading-tight">
            Smart 3D Cargo Packing, AI Batching &amp; Live Fleet Dispatch
          </h1>

          <p className="text-slate-300 text-sm sm:text-base leading-relaxed max-w-2xl">
            Ship via Road, Air, or Sea with instant AI Delivery Windows, corridor order consolidation, 3D LIFO packing, and real-time driver GPS milestones.
          </p>

          {/* Role-Aware Quick CTA row */}
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              onClick={() => handleProClick(userRole === 'admin' ? '/admin' : userRole === 'driver' ? '/driver' : '/book')}
              className="bg-gradient-to-r from-brand-600 to-indigo-600 hover:from-brand-500 hover:to-indigo-500 text-white font-bold text-sm px-6 py-3 rounded-xl shadow-lg shadow-brand-600/25 transition flex items-center gap-2"
            >
              <PackageCheck className="h-4 w-4" />
              <span>
                {userRole === 'admin'
                  ? 'Open Command Center'
                  : userRole === 'driver'
                    ? 'Open Driver Console'
                    : isLoggedIn
                      ? 'Book / Track Shipment'
                      : 'Ship a Load (Customer)'}
              </span>
              <ArrowRight className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={scrollToEstimator}
              className="bg-white/10 hover:bg-white/15 border border-white/20 text-white font-semibold text-sm px-5 py-3 rounded-xl backdrop-blur-md transition flex items-center gap-2"
            >
              <Box className="h-4 w-4 text-emerald-300" />
              <span>Free 3D Space Estimator</span>
            </button>

            {!isLoggedIn && (
              <button
                onClick={showAuthModal}
                className="text-xs text-slate-300 hover:text-white px-3 py-2 transition underline underline-offset-4"
              >
                Sign In (Customer / Admin / Driver)
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3-Step Visual Workflow Strip */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {[
          {
            step: '01',
            title: 'Book & Pick Your Mode',
            desc: 'Customers choose Road, Air, or Sea, pickup time & priority. AI predicts your exact ETA window.',
            icon: Truck,
            color: 'text-blue-500 bg-blue-500/10',
          },
          {
            step: '02',
            title: 'AI Batching + 3D LIFO',
            desc: 'AI pools compatible corridors, checks 3D truck limits per driver, and lets Fleet Admin approve dispatch.',
            icon: Zap,
            color: 'text-amber-500 bg-amber-500/10',
          },
          {
            step: '03',
            title: 'Live Driver GPS Tracking',
            desc: 'Drivers stream real-time GPS & update milestones while customers track every stage live.',
            icon: Shield,
            color: 'text-emerald-500 bg-emerald-500/10',
          },
        ].map(({ step, title, desc, icon: Icon, color }) => (
          <SpotlightCard
            key={step}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-xs"
          >
            <div className="flex items-start gap-3.5">
              <div className={`p-2.5 rounded-xl shrink-0 ${color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-mono font-bold text-slate-400">STEP {step}</span>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{desc}</p>
              </div>
            </div>
          </SpotlightCard>
        ))}
      </section>

      {/* 2. Free 3D Cargo Space Estimator */}
      <section id="guest-estimator-section" className="space-y-4 scroll-mt-6">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-3 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <span>Free 3D Cargo Space Estimator</span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                Instant Fit Test
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Add carton dimensions below to instantly calculate volume utilization, weight capacity, and 2D/3D arrangement.
            </p>
          </div>
          <Link
            to="/inventory"
            className="hidden sm:inline-flex items-center gap-1 text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline"
          >
            <span>Open Inventory</span>
            <ChevronRight className="w-4 h-4" />
          </Link>
        </div>

        <GuestEstimator />
      </section>

      {/* 3. Advanced Modules (Available after Sign-in) */}
      <section className="space-y-4 pt-4 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              <span>Advanced Logistics Modules</span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {isLoggedIn ? '(Unlocked)' : '(Sign In to Access)'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Sign in with your account to access enterprise route planning, multi-modal air/sea, and AI models.
            </p>
          </div>

          {!isLoggedIn && (
            <button
              onClick={showAuthModal}
              className="text-xs font-semibold text-brand-600 dark:text-brand-400 hover:underline flex items-center gap-1"
            >
              <span>Sign in to unlock</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {/* 3D Truck */}
          <SpotlightCard
            onClick={() => handleProClick('/optimizer')}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-brand-500/50 dark:hover:border-brand-500/40 p-4 rounded-xl text-left shadow-xs hover:shadow-md group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-400 group-hover:scale-105 transition-transform">
                <Box className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">3D Truck Optimizer</p>
                <p className="text-[11px] text-slate-400 truncate">Physics Wall-Fill & CoG</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </SpotlightCard>
          {/* Air */}
          <SpotlightCard
            onClick={() => handleProClick('/air-optimizer')}
            spotlightColor="rgba(16, 185, 129, 0.16)"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 p-4 rounded-xl text-left shadow-sm group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
                <Plane className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">Air Cargo ULD</p>
                <p className="text-[11px] text-slate-400 truncate">Contour Boeing/Airbus</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </SpotlightCard>

          {/* Sea */}
          <SpotlightCard
            onClick={() => handleProClick('/sea-optimizer')}
            spotlightColor="rgba(168, 85, 247, 0.16)"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 p-4 rounded-xl text-left shadow-sm group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-purple-500/10 text-purple-600 dark:text-purple-400 group-hover:scale-105 transition-transform">
                <Anchor className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">Sea Container</p>
                <p className="text-[11px] text-slate-400 truncate">20ft / 40ft ISO Shipping</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </SpotlightCard>

          {/* Route */}
          <SpotlightCard
            onClick={() => handleProClick('/route')}
            spotlightColor="rgba(59, 130, 246, 0.16)"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 p-4 rounded-xl text-left shadow-sm group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 group-hover:scale-105 transition-transform">
                <Map className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">Route Planning</p>
                <p className="text-[11px] text-slate-400 truncate">Multi-stop Road Routing</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </SpotlightCard>

          {/* Performance */}
          <SpotlightCard
            onClick={() => handleProClick('/performance')}
            spotlightColor="rgba(245, 158, 11, 0.16)"
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 p-4 rounded-xl text-left shadow-sm group"
          >
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 group-hover:scale-105 transition-transform">
                <TrendingUp className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">AI Performance</p>
                <p className="text-[11px] text-slate-400 truncate">Model Metrics &amp; SHAP</p>
              </div>
              <ChevronRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </SpotlightCard>
        </div>
      </section>
    </div>
  );
};