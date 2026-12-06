import React, { lazy, Suspense, useEffect, useState } from 'react';
const PublicServices = lazy(() => import('./PublicServices'));
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../services/AuthContext';
import api from '../services/api';
import { getHomeRoute } from '../config/routePermissions';
import { API_CONFIG } from '../config/api.config';
import AccessibilityControls from '../components/AccessibilityControls';
import ScrollReveal from '../components/ScrollReveal';
import { HOME_TRANSLATIONS } from '../utils/homeTranslations';
import {
  Calendar,
  CreditCard,
  UserCheck,
  Search,
  PhoneCall,
  Clock,
  Heart,
  Shield,
  Activity,
  MapPin,
  ChevronRight,
  Stethoscope,
  Baby,
  Brain,
  Bone,
  Flame,
  Ambulance,
  CheckCircle2,
  Lock,
  User,
  ArrowRight,
  Globe,
  Sparkles,
  X,
  FileText,
  QrCode,
  BedDouble,
  Users,
  Printer,
  Dumbbell,
  Menu
} from 'lucide-react';

export default function Home() {
  const navigate = useNavigate();
  const { login, user, isAuthenticated } = useAuth();
  const [scrolled, setScrolled] = useState(false);
  const [heroProgress, setHeroProgress] = useState(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      setHeroProgress(Math.min(1, Math.max(0, y / 220)));
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Active Modals
  const [activeModal, setActiveModal] = useState(null); // 'book' | 'pay' | 'doctor' | 'ward' | 'login'
  const [, setBookingStep] = useState(1);
  const [bookingDept, setBookingDept] = useState('');
  const [lang, setLang] = useState(() => {
    const saved = localStorage.getItem('smartcare_lang');
    return saved === 'FR' || saved === 'RW' ? saved : 'EN';
  });
  const t = HOME_TRANSLATIONS[lang] || HOME_TRANSLATIONS.EN;

  const toggleLang = () => {
    const order = ['EN', 'FR', 'RW'];
    const next = order[(order.indexOf(lang) + 1) % order.length];
    setLang(next);
    localStorage.setItem('smartcare_lang', next);
  };

  // Pay Bill Form state
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [momoPhone, setMomoPhone] = useState('');
  const [momoProvider, setMomoProvider] = useState('MTN');
  const [paySuccess, setPaySuccess] = useState(false);
  const [payLoading, setPayLoading] = useState(false);

  // Staff Login Modal state
  const [loginUser, setLoginUser] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loginLoading, setLoginLoading] = useState(false);

  const openVisitModal = () => setActiveModal('ward');

  const specialties = [
    {
      id: 'cardiology',
      name: 'Cardiology',
      desc: 'Comprehensive heart care, ECG & vascular treatment.',
      icon: Heart,
      bg: 'bg-rose-50',
      text: 'text-rose-600',
      border: 'border-rose-100',
      tag: 'Heart Center'
    },
    {
      id: 'neurology',
      name: 'Neurology',
      desc: 'Expert neurological care, head trauma & rehabilitation.',
      icon: Brain,
      bg: 'bg-purple-50',
      text: 'text-purple-600',
      border: 'border-purple-100',
      tag: 'Brain & Spine'
    },
    {
      id: 'orthopedics',
      name: 'Orthopedics',
      desc: 'Advanced bone, joint surgeries & physical therapy.',
      icon: Bone,
      bg: 'bg-blue-50',
      text: 'text-blue-600',
      border: 'border-blue-100',
      tag: 'Bone & Joints'
    },
    {
      id: 'maternity',
      name: 'Maternity Care',
      desc: 'Complete mother & child care, safe delivery bundles.',
      icon: Baby,
      bg: 'bg-emerald-50',
      text: 'text-emerald-600',
      border: 'border-emerald-100',
      tag: 'Mother & Baby'
    },
    {
      id: 'oncology',
      name: 'Oncology',
      desc: 'Personalized cancer diagnosis, chemotherapy & support.',
      icon: Flame,
      bg: 'bg-amber-50',
      text: 'text-amber-600',
      border: 'border-amber-100',
      tag: 'Cancer Unit'
    },
    {
      id: 'physiotherapy',
      name: 'Physiotherapy & Rehab',
      desc: 'Muscle injury recovery, joint mobility, sports & trauma therapy.',
      icon: Dumbbell,
      bg: 'bg-teal-50',
      text: 'text-teal-600',
      border: 'border-teal-100',
      tag: 'Muscle Recovery'
    },
    {
      id: 'emergency',
      name: 'Emergency Care',
      desc: '24/7 trauma response, ambulance & critical triage.',
      icon: Ambulance,
      bg: 'bg-red-50',
      text: 'text-red-600',
      border: 'border-red-100',
      tag: '24/7 Immediate'
    }
  ];

  const handleStaffLogin = async (e) => {
    if (e) e.preventDefault();

    setLoginLoading(true);
    setLoginError('');

    try {
      const res = await login(loginUser, loginPass);

      if (res.success) {
        setActiveModal(null);

        navigate(getHomeRoute(res.user), {
          replace: true,
        });
      } else {
        setLoginError(res.message);
      }
    } catch {
      setLoginError(
        'Could not reach the backend API.'
      );
    } finally {
      setLoginLoading(false);
    }
  };


  // Public booking and payment require dedicated verified public APIs.

  const handlePaySubmit = async (e) => {
    e.preventDefault();
    setPayLoading(false);
    setPaySuccess(false);
    window.alert('Online payment is not available yet. Please contact the hospital at +250 788 725 001 for billing assistance.');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col selection:bg-brand-600 selection:text-white">
      {/* 2. MAIN NAVIGATION BAR (transforms into floating pill on scroll) */}
      <header
        className={`sticky z-40 transition-all duration-300 ${
          scrolled
            ? 'top-3 mx-3 sm:mx-8 rounded-full bg-white/95 backdrop-blur-md border border-slate-200/80 shadow-lg'
            : 'top-0 bg-white/95 backdrop-blur-md border-b border-slate-200/80 shadow-xs'
        }`}
      >
        <div className={`max-w-7xl mx-auto px-3 sm:px-8 flex items-center justify-between gap-2 sm:gap-4 transition-all duration-300 ${scrolled ? 'h-16' : 'h-20'}`}>
          {/* Hospital Logo */}
          <div className="flex items-center gap-2 sm:gap-3.5 cursor-pointer min-w-0" onClick={() => navigate('/')}>
            <img src={`${import.meta.env.BASE_URL}smartcare-logo.svg`} alt="SmartCare logo" className="w-9 h-9 sm:w-12 sm:h-12 object-contain rounded-lg bg-white shrink-0" />
            <div className="min-w-0">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <span className="font-extrabold text-slate-900 text-base sm:text-xl tracking-tight truncate">SmartCare</span>
                <span className="text-brand-600 font-extrabold text-base sm:text-xl truncate">Hospital</span>
              </div>
              <p className="hidden sm:block text-xs font-medium text-slate-500 tracking-wide">
                {t.tagline}
              </p>
            </div>
          </div>

          {/* Desktop Nav Links */}
          <nav className="hidden lg:flex items-center gap-6 text-sm font-semibold text-slate-600 whitespace-nowrap">
            <a href="#hero" className="text-brand-600 hover:text-brand-700">{t.navHome}</a>
            <button onClick={() => setActiveModal('doctor')} className="hover:text-brand-600 transition">
              {t.navFindDoctor}
            </button>
            <a href="#specialties" className="hover:text-brand-600 transition">{t.navSpecialties}</a>
            <button onClick={() => setActiveModal('hours')} className="hover:text-brand-600 transition">
              {t.navVisitingHours}
            </button>
            <button onClick={() => setActiveModal('contact')} className="hover:text-brand-600 transition">
              {t.navContactUs}
            </button>
          </nav>

          {/* Right Action Controls: Text size, Dark mode, Language, Staff Login */}
          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center gap-1.5 rounded-2xl bg-slate-50 p-1 border border-slate-200/80">
              <AccessibilityControls />
              <button
                type="button"
                onClick={toggleLang}
                title="Switch language (EN / FR / RW)"
                aria-label="Switch language between English, French, and Kinyarwanda"
                className="hidden sm:flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 text-xs font-bold uppercase transition whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />
                <span>{lang}</span>
              </button>
            </div>
            <button
              onClick={() => navigate(isAuthenticated && user ? getHomeRoute(user) : '/login')}
              className="hidden sm:flex px-4 py-2.5 text-xs font-bold text-slate-700 hover:text-brand-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition items-center gap-1.5 whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              {isAuthenticated && user ? t.myWorkspace : t.staffLogin}
            </button>
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
              aria-controls="home-mobile-nav"
              className="lg:hidden p-2.5 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 transition"
            >
              {mobileNavOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
            </button>
          </div>
        </div>
        {mobileNavOpen && (
          <nav
            id="home-mobile-nav"
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-slate-200/80 bg-white px-4 py-3 space-y-1 text-sm font-semibold text-slate-700 rounded-b-2xl shadow-md"
          >
            <a href="#hero" onClick={() => setMobileNavOpen(false)} className="block px-3 py-2 rounded-xl hover:bg-slate-100 text-brand-600">{t.navHome}</a>
            <button type="button" onClick={() => { setMobileNavOpen(false); setActiveModal('doctor'); }} className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100">{t.navFindDoctor}</button>
            <a href="#specialties" onClick={() => setMobileNavOpen(false)} className="block px-3 py-2 rounded-xl hover:bg-slate-100">{t.navSpecialties}</a>
            <button type="button" onClick={() => { setMobileNavOpen(false); setActiveModal('hours'); }} className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100">{t.navVisitingHours}</button>
            <button type="button" onClick={() => { setMobileNavOpen(false); setActiveModal('contact'); }} className="w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100">{t.navContactUs}</button>
            <button
              type="button"
              onClick={() => toggleLang()}
              className="sm:hidden w-full text-left px-3 py-2 rounded-xl hover:bg-slate-100 flex items-center gap-2"
            >
              <Globe className="w-4 h-4 text-brand-600" aria-hidden="true" />
              <span>Language: {lang}</span>
            </button>
            <button
              type="button"
              onClick={() => { setMobileNavOpen(false); navigate(isAuthenticated && user ? getHomeRoute(user) : '/login'); }}
              className="w-full text-left px-3 py-2 rounded-xl bg-slate-100 text-slate-900 flex items-center gap-2"
            >
              <Lock className="w-4 h-4" aria-hidden="true" />
              {isAuthenticated && user ? t.myWorkspace : t.staffLogin}
            </button>
          </nav>
        )}
      </header>

      {/* 3. HERO & QUICK ACCESS SECTION (Scroll cross-fade left + sticky Quick Access right) */}
      <section id="hero" className="relative pt-8 pb-16 lg:pb-32 px-4 sm:px-8 overflow-x-clip bg-gradient-to-b from-white via-brand-50/40 to-slate-50">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-start lg:min-h-[680px]">

          {/* Left Column: Cross-fades from "Advanced Care" to Doctor Image on scroll */}
          <div className="lg:col-span-8 lg:sticky lg:top-28 flex flex-col justify-between">
            <div className="relative lg:min-h-[380px]">
              {/* Layer 1: Advanced Care headline & CTAs (fades out on scroll) */}
              <div
                className="sc-stagger transition-all duration-150"
                style={{
                  opacity: Math.max(0, 1 - heroProgress * 1.25),
                  transform: `translateY(${-heroProgress * 20}px)`,
                  pointerEvents: heroProgress > 0.65 ? 'none' : 'auto',
                }}
              >
              {/* Trust Badge */}
              <div className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full bg-brand-50 border border-brand-200 text-brand-800 text-xs font-semibold mb-6 shadow-xs">
                <div className="flex -space-x-1.5">
                  <div className="w-5 h-5 rounded-full bg-brand-600 text-[10px] text-white flex items-center justify-center font-bold">A</div>
                  <div className="w-5 h-5 rounded-full bg-emerald-600 text-[10px] text-white flex items-center justify-center font-bold">M</div>
                  <div className="w-5 h-5 rounded-full bg-purple-600 text-[10px] text-white flex items-center justify-center font-bold">J</div>
                </div>
                <span>{t.heroBadge}</span>
              </div>

              {/* Main Headline */}
              <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold text-slate-900 tracking-tight leading-[1.12]">
                {t.heroHeadline1} <br />
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-500 via-brand-600 to-teal-500">
                  {t.heroHeadline2}
                </span>
              </h1>

              {/* Subtext */}
              <p className="mt-5 text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
                {t.heroSubtext}
              </p>

              {/* Primary Call to Action buttons */}
              <div className="mt-8 flex flex-wrap items-center gap-3 sm:gap-4">
                <button
                  onClick={() => {
                    setBookingStep(1);
                    setActiveModal('book');
                  }}
                  className="px-7 py-3.5 bg-brand-600 hover:bg-brand-700 active:bg-brand-800 text-white font-bold rounded-2xl shadow-lg shadow-brand-600/30 transition flex items-center gap-2 text-sm sm:text-base group"
                >
                  <span>{t.bookAnAppointment}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                </button>
                {isAuthenticated && user && (
                  <button
                    onClick={() => navigate(getHomeRoute(user))}
                    className="px-6 py-3.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-2xl shadow-xs transition flex items-center gap-2 text-sm sm:text-base"
                  >
                    <span>{t.goToWorkspace}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                )}
              </div>
              </div>

              {/* Layer 2: Doctor Image & Emergency Callout (fades in to replace Advanced Care on desktop scroll) */}
              <div
                className="hidden sm:block lg:absolute lg:inset-0 mt-10 lg:mt-0 relative rounded-3xl overflow-hidden border border-slate-200 shadow-xl bg-slate-100 transition-all duration-150"
                style={{
                  opacity: typeof window !== 'undefined' && window.innerWidth >= 1024 ? heroProgress : 1,
                  transform:
                    typeof window !== 'undefined' && window.innerWidth >= 1024
                      ? `scale(${0.96 + heroProgress * 0.04}) translateY(${(1 - heroProgress) * 16}px)`
                      : undefined,
                  pointerEvents:
                    typeof window !== 'undefined' && window.innerWidth >= 1024 && heroProgress < 0.25
                      ? 'none'
                      : 'auto',
                }}
              >
                <img
                  src="https://images.unsplash.com/photo-1622253692010-333f2da6031d?auto=format&fit=crop&w=1200&q=80"
                  alt="SmartCare Clinical Doctors"
                  className="w-full h-72 sm:h-80 lg:h-full object-cover object-top hover:scale-105 transition duration-700"
                />

                {/* Community Health Overlay (bottom-left of doctor image) */}
                <div className="hidden md:block absolute bottom-4 left-4 sm:bottom-6 sm:left-6 bg-gradient-to-br from-brand-600/95 to-brand-800/95 backdrop-blur-md text-white p-4 rounded-2xl shadow-lg max-w-xs border border-white/15">
                  <span className="inline-block text-[10px] font-bold uppercase tracking-wider text-brand-200 bg-white/10 px-2 py-0.5 rounded-full mb-1.5">
                    Community Health
                  </span>
                  <h4 className="text-sm font-bold">Your Health, Our Priority</h4>
                  <p className="text-[11px] text-brand-100 mt-1 leading-snug">
                    Personalized care with certified doctors & affordable packages.
                  </p>
                  <button
                    onClick={() => setActiveModal('doctor')}
                    className="mt-2.5 px-3 py-1.5 bg-white text-brand-700 hover:bg-brand-50 font-bold rounded-xl text-[11px] transition"
                  >
                    Meet Our Doctors
                  </button>
                </div>

                {/* Emergency Floating Badge (As seen in Dribbble) */}
                <div className="absolute bottom-4 right-4 sm:bottom-6 sm:right-6 bg-white/95 backdrop-blur-md p-4 rounded-2xl shadow-lg border border-rose-100 flex items-center gap-3.5 max-w-xs">
                  <div className="w-12 h-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <PhoneCall className="w-6 h-6 animate-bounce" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Need Immediate Help?</p>
                    <p className="text-[11px] text-slate-500">Emergency team is available 24/7</p>
                    <a href="tel:+250788725001" className="text-sm font-extrabold text-rose-600 hover:underline">
                      +250 788 725 001
                    </a>
                  </div>
                </div>
              </div>

              {/* 4 Feature Indicator Pills */}
              <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="flex items-center gap-3 p-3 bg-white rounded-2xl border border-slate-100 shadow-xs">
                  <div className="w-10 h-10 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center shrink-0">
                    <Clock className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">24/7 Emergency</p>
                    <p className="text-[10px] text-slate-500">Always here for you</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 bg-white rounded-2xl border border-slate-100 shadow-xs">
                  <div className="w-10 h-10 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center shrink-0">
                    <Stethoscope className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Expert Doctors</p>
                    <p className="text-[10px] text-slate-500">Certified Specialists</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 bg-white rounded-2xl border border-slate-100 shadow-xs">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <Activity className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Advanced Lab</p>
                    <p className="text-[10px] text-slate-500">Modern Diagnostics</p>
                  </div>
                </div>

                <div className="flex items-center gap-3 p-3 bg-white rounded-2xl border border-slate-100 shadow-xs">
                  <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                    <Heart className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-900">Patient First</p>
                    <p className="text-[10px] text-slate-500">Warm & Compassionate</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Action Sidecard (stays still while hero cross-fades) */}
          <div className="lg:col-span-4 lg:sticky lg:top-28 space-y-6">
            <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/90 shadow-card">
              <div className="space-y-3">
                {/* 1. Book Appointment */}
                <button
                  onClick={() => {
                    setBookingStep(1);
                    setActiveModal('book');
                  }}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl border border-slate-100 hover:border-brand-200 bg-slate-50/60 hover:bg-brand-50/40 transition group text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-brand-600 text-white flex items-center justify-center shadow-sm">
                      <Calendar className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 group-hover:text-brand-700 transition">
                        {t.bookAppointment}
                      </p>
                      <p className="text-xs text-slate-500">{t.bookAppointmentSub}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-brand-600 group-hover:translate-x-1 transition" />
                </button>

                {/* 2. Find a Doctor */}
                <button
                  onClick={() => setActiveModal('doctor')}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl border border-slate-100 hover:border-teal-200 bg-slate-50/60 hover:bg-teal-50/40 transition group text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-teal-600 text-white flex items-center justify-center shadow-sm">
                      <Stethoscope className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 group-hover:text-teal-700 transition">
                        {t.navFindDoctor}
                      </p>
                      <p className="text-xs text-slate-500">{t.findDoctorSub}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-teal-600 group-hover:translate-x-1 transition" />
                </button>

                {/* 3. Visit a Patient / Wards */}
                <button
                  onClick={openVisitModal}
                  className="w-full flex items-center justify-between p-3.5 rounded-2xl border border-slate-100 hover:border-amber-200 bg-slate-50/60 hover:bg-amber-50/40 transition group text-left"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm">
                      <Clock className="w-5 h-5" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-900 group-hover:text-amber-700 transition">
                        {t.visitPatient}
                      </p>
                      <p className="text-xs text-slate-500">{t.visitPatientSub}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-amber-600 group-hover:translate-x-1 transition" />
                </button>
              </div>
            </div>

            {/* Our Location Card */}
            <a
              href="https://www.google.com/maps/search/?api=1&query=KG+125+St,+Nyarugenge,+Kigali"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open Kigali Main Center in Google Maps"
              className="block bg-white rounded-3xl p-5 border border-slate-200 shadow-xs hover:border-blue-200 hover:shadow-sm transition group"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <h5 className="text-sm font-bold text-slate-900 group-hover:text-blue-600 transition">
                      Kigali Main Center
                    </h5>
                    <p className="text-xs text-slate-500 mt-0.5">KG 125 St, Nyarugenge, Kigali</p>
                    <p className="text-[11px] font-semibold text-emerald-600 mt-1">● Open 24/7 for All Patients</p>
                  </div>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-1 transition shrink-0" />
              </div>
            </a>
          </div>
        </div>
      </section>

      {/* 4. OUR SPECIALITIES SECTION (Pastel Card Grid matching Dribbble) */}
      <section id="specialties" className="py-16 px-4 sm:px-8 bg-white border-t border-slate-200/60">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-brand-600">
                {t.specEyebrow}
              </span>
              <h2 className="text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
                {t.specTitle}
              </h2>
            </div>
            <button
              onClick={() => {
                setBookingStep(1);
                setActiveModal('book');
              }}
              className="text-sm font-bold text-brand-600 hover:text-brand-700 flex items-center gap-1 group self-start"
            >
              <span>{t.bookBySpec}</span>
              <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition" />
            </button>
          </div>

          <ScrollReveal>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-5 sc-stagger">
            {specialties.map((spec) => {
              const Icon = spec.icon;
              return (
                <div
                  key={spec.id}
                  onClick={() => {
                    setBookingDept(spec.name);
                    setBookingStep(1);
                    setActiveModal('book');
                  }}
                  className={`p-5 rounded-3xl border ${spec.border} ${spec.bg} hover:shadow-card hover:-translate-y-1 transition duration-300 cursor-pointer flex flex-col justify-between`}
                >
                  <div>
                    <div className={`w-12 h-12 rounded-2xl bg-white shadow-xs flex items-center justify-center ${spec.text} mb-4`}>
                      <Icon className="w-6 h-6" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      {spec.tag}
                    </span>
                    <h4 className="text-base font-bold text-slate-900 mt-1">{spec.name}</h4>
                    <p className="text-xs text-slate-500 mt-2 line-clamp-3 leading-relaxed">
                      {spec.desc}
                    </p>
                  </div>
                  <div className="mt-5 pt-3 border-t border-slate-200/40 flex items-center justify-between text-xs font-semibold text-slate-700">
                    <span>Consult Doctor</span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </div>
              );
            })}
          </div>
          </ScrollReveal>
        </div>
      </section>

      {/* 5. STATS BANNER: "Excellence in Every Step" */}
      <section className="bg-gradient-to-r from-brand-900 via-slate-900 to-brand-950 text-white py-12 px-4 sm:px-8">
        <ScrollReveal>
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-8">
          <div className="max-w-xs">
            <h3 className="text-2xl font-extrabold tracking-tight">{t.statsTitle}</h3>
            <p className="text-xs text-slate-400 mt-1">{t.statsSub}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 sm:gap-12 flex-1 sc-stagger">
            <div className="border-l-2 border-brand-500 pl-4">
              <p className="text-3xl font-extrabold text-white">50,000+</p>
              <p className="text-xs text-slate-400 font-medium mt-1">{t.happyPatients}</p>
            </div>
            <div className="border-l-2 border-brand-500 pl-4">
              <p className="text-3xl font-extrabold text-white">250+</p>
              <p className="text-xs text-slate-400 font-medium mt-1">{t.expertDoctors}</p>
            </div>
            <div className="border-l-2 border-brand-500 pl-4">
              <p className="text-3xl font-extrabold text-white">15+</p>
              <p className="text-xs text-slate-400 font-medium mt-1">{t.clinicalSpecialties}</p>
            </div>
            <div className="border-l-2 border-brand-500 pl-4">
              <p className="text-3xl font-extrabold text-emerald-400">24/7</p>
              <p className="text-xs text-slate-400 font-medium mt-1">{t.emergencyHospital}</p>
            </div>
          </div>
        </div>
        </ScrollReveal>
      </section>

      {/* 6. FOOTER */}
      <footer className="bg-slate-900 text-slate-400 py-12 px-4 sm:px-8 border-t border-slate-800 text-xs">
        <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-4 gap-8">
          <div>
            <div className="flex items-center gap-2 mb-3">
              <img src={`${import.meta.env.BASE_URL}smartcare-logo.svg`} alt="SmartCare logo" className="w-8 h-8 object-contain rounded-lg bg-white shrink-0" />
              <span className="text-base font-bold text-white">SmartCare Hospital</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-400">
              National healthcare management system bringing simple, accessible healthcare to urban and rural families.
            </p>
          </div>

          <div>
            <h5 className="font-bold text-white mb-3 text-sm">Quick Services</h5>
            <ul className="space-y-2">
              <li><button onClick={() => setActiveModal('book')} className="hover:text-white">Book Doctor Appointment</button></li>
              <li><button onClick={() => setActiveModal('pay')} className="hover:text-white">Pay Invoice with Mobile Money</button></li>
              <li><button onClick={() => setActiveModal('doctor')} className="hover:text-white">Find a Doctor</button></li>
              <li><button onClick={openVisitModal} className="hover:text-white">Visiting Hours & Ward Guides</button></li>
            </ul>
          </div>

          <div>
            <h5 className="font-bold text-white mb-3 text-sm">Patient Care</h5>
            <ul className="space-y-2">
              <li><button onClick={() => navigate('/login')} className="hover:text-white">Patient Micro-Portal</button></li>
              <li><button onClick={() => setActiveModal('book')} className="hover:text-white">Instant Check-in Pass</button></li>
              <li><span>Hospital contact: +250 788 725 001</span></li>
              <li><span>Ambulance Dispatch: +250 788 725 001</span></li>
            </ul>
          </div>

          <div>
            <h5 className="font-bold text-white mb-3 text-sm">Staff & Administration</h5>
            <p className="text-xs text-slate-400 mb-3">
              Authorized clinical staff, nurses, physicians, and administrative officers:
            </p>
            <button
              onClick={() => navigate('/login')}
              className="px-4 py-2.5 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl text-xs transition flex items-center gap-2"
            >
              <Lock className="w-3.5 h-3.5" />
              Open Staff Workstation
            </button>
          </div>
        </div>

        <div className="max-w-7xl mx-auto mt-10 pt-6 border-t border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px]">
          <p>© 2026 SmartCare HMS. All Rights Reserved. Built for Rwandan Healthcare.</p>
          <p className="font-mono text-slate-500">Live API: {API_CONFIG.baseURL}</p>
        </div>
      </footer>

      {/* ========================================================================= */}
      {/* MODAL 1: SIMPLE RURAL-FRIENDLY BOOK APPOINTMENT WIZARD */}
      {/* ========================================================================= */}
      {activeModal === 'book' && (<div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-xl max-h-[90vh] overflow-auto sc-modal-in"><button aria-label="Close" className="float-right" onClick={() => { setBookingDept(''); setActiveModal(null); }}><X /></button><Suspense fallback={<p role="status">Loading service…</p>}><PublicServices mode="book" embedded department={bookingDept} /></Suspense></div></div>)}

      {/* ========================================================================= */}
      {/* MODAL 3: FIND DOCTOR MODAL */}
      {/* ========================================================================= */}
      {activeModal === 'doctor' && (<div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-xl max-h-[90vh] overflow-auto"><button aria-label="Close" className="float-right" onClick={() => setActiveModal(null)}><X /></button><Suspense fallback={<p role="status">Loading service…</p>}><PublicServices mode="doctors" embedded /></Suspense></div></div>)}

      {activeModal === 'ward' && (<div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4"><div className="bg-white rounded-3xl p-6 w-full max-w-xl max-h-[90vh] overflow-auto"><button aria-label="Close" className="float-right" onClick={() => setActiveModal(null)}><X /></button><Suspense fallback={<p role="status">Loading service…</p>}><PublicServices mode="visit" embedded /></Suspense></div></div>)}

      {activeModal === 'hours' && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200/80 relative overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-brand-500 via-brand-600 to-teal-500" />
            <div className="p-6 sm:p-7">
              <button
                aria-label="Close"
                onClick={() => setActiveModal(null)}
                className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3.5 mb-5">
                <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 leading-tight">Hospital Visiting Hours</h3>
                  <p className="text-xs text-slate-500 mt-0.5">Daily inpatient visitation schedule</p>
                </div>
              </div>

              <div className="space-y-2.5 my-4 text-xs">
                <div className="p-3.5 bg-slate-50/80 hover:bg-slate-50 rounded-2xl border border-slate-200/80 flex justify-between items-center gap-3 transition">
                  <span className="font-semibold text-slate-800">Morning Session</span>
                  <span className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 border border-brand-100 font-mono font-bold whitespace-nowrap">
                    06:00 AM – 08:00 AM
                  </span>
                </div>
                <div className="p-3.5 bg-slate-50/80 hover:bg-slate-50 rounded-2xl border border-slate-200/80 flex justify-between items-center gap-3 transition">
                  <span className="font-semibold text-slate-800">Midday Lunch Session</span>
                  <span className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 border border-brand-100 font-mono font-bold whitespace-nowrap">
                    12:00 PM – 02:00 PM
                  </span>
                </div>
                <div className="p-3.5 bg-slate-50/80 hover:bg-slate-50 rounded-2xl border border-slate-200/80 flex justify-between items-center gap-3 transition">
                  <span className="font-semibold text-slate-800">Evening Session</span>
                  <span className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 border border-brand-100 font-mono font-bold whitespace-nowrap">
                    05:00 PM – 07:30 PM
                  </span>
                </div>
              </div>

              <div className="p-3.5 bg-brand-50/70 border border-brand-100 text-slate-700 rounded-2xl text-[11px] leading-relaxed">
                <strong className="text-brand-800">Ward Policy:</strong> Maximum 2 visitors per patient bed at a time. Want to guarantee your entry? Book a Digital Visitor Pass from Quick Access.
              </div>

              <div className="mt-5 flex gap-3">
                <button
                  onClick={openVisitModal}
                  className="flex-1 py-3 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl text-xs shadow-sm shadow-brand-600/20 transition"
                >
                  Book a Visitor Pass →
                </button>
                <button
                  onClick={() => setActiveModal(null)}
                  className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeModal === 'contact' && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full shadow-2xl border border-slate-200/80 relative overflow-hidden">
            <div className="h-1.5 bg-gradient-to-r from-brand-500 via-brand-600 to-teal-500" />
            <div className="p-6 sm:p-7">
              <button
                aria-label="Close"
                onClick={() => setActiveModal(null)}
                className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 hover:text-slate-700 flex items-center justify-center transition"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-3.5 mb-5">
                <div className="w-11 h-11 rounded-2xl bg-brand-50 text-brand-600 ring-1 ring-brand-100 flex items-center justify-center shrink-0">
                  <PhoneCall className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-slate-900 leading-tight">{t.navContactUs}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">24/7 Hospital &amp; Emergency Lines</p>
                </div>
              </div>

              <div className="space-y-2.5 my-4 text-xs">
                <a
                  href="tel:+250788725001"
                  className="p-3.5 bg-slate-50/80 hover:bg-brand-50 rounded-2xl border border-slate-200/80 flex justify-between items-center gap-3 transition"
                >
                  <span className="font-semibold text-slate-800 flex items-center gap-2">
                    <PhoneCall className="w-4 h-4 text-brand-600" />
                    Hospital contact
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-brand-50 text-brand-700 border border-brand-100 font-mono font-bold whitespace-nowrap">
                    +250 788 725 001
                  </span>
                </a>
                <a
                  href="tel:+250788725001"
                  className="p-3.5 bg-rose-50/60 hover:bg-rose-50 rounded-2xl border border-rose-200 flex justify-between items-center gap-3 transition"
                >
                  <span className="font-semibold text-slate-800 flex items-center gap-2">
                    <Ambulance className="w-4 h-4 text-rose-600" />
                    Ambulance Dispatch
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-700 border border-rose-200 font-mono font-bold whitespace-nowrap">
                    +250 788 725 001
                  </span>
                </a>
              </div>

              <div className="mt-5 flex justify-end">
                <button
                  onClick={() => setActiveModal(null)}
                  className="px-5 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: STAFF & CLINICAL WORKSTATION SIGN IN */}
      {/* ========================================================================= */}
      {activeModal === 'login' && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-slate-100 relative max-h-[95vh] overflow-y-auto">
            <button
              onClick={() => setActiveModal(null)}
              className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200 flex items-center justify-center font-bold"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-2xl bg-brand-50 text-brand-600 mx-auto flex items-center justify-center mb-2 shadow-xs">
                <Lock className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-extrabold text-slate-900">Hospital Staff Portal</h3>
              <p className="text-xs text-slate-500">Sign in to your clinical or administrative workstation</p>
            </div>

            {loginError && (
              <div className="mb-4 p-3.5 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-xl flex items-center gap-2">
                <span>⚠️</span>
                <span>{loginError}</span>
              </div>
            )}

            <form onSubmit={handleStaffLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Username</label>
                <div className="relative">
                  <User className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    required
                    value={loginUser}
                    onChange={(e) => setLoginUser(e.target.value)}
                    placeholder="Enter your username"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:ring-2 focus:ring-brand-500 outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-3 bg-brand-600 hover:bg-brand-700 text-white font-bold rounded-xl text-sm shadow-md transition disabled:opacity-50"
              >
                {loginLoading ? 'Authenticating...' : 'Sign In to Workstation'}
              </button>
            </form>


          </div>
        </div>
      )}
    </div>
  );
}
