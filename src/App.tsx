import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Camera, Plus, X, Upload, ArrowLeft, CheckCircle2, SlidersHorizontal,
  Calendar, ArrowRight, Building2, Sparkles, AlertCircle,
  Trash2, ArrowLeftCircle, Utensils, Car, Monitor, MoreHorizontal, LogOut,
  ChevronDown, Settings, ShoppingBag, Coffee, Home, Zap, Heart, Gift, Briefcase,
  Gamepad2, Music, Plane, Dumbbell, Palette, Save, Trash, DollarSign, Receipt
} from 'lucide-react';
import { supabase } from "./supabase";
import { SmokeyBackground, LoginForm, SignUpForm, VerifyRedirect } from "./login-form";

// --- Types ---
interface Transaction {
  id: number;
  filename: string;
  timestamp: string;
  amount: string;
  company: string;
  date: string;
  time?: string;
  category: string;
  category_id?: number;
  status: string;
  aiError?: string;
  image_url?: string;
  user_id?: string;
}

interface Category {
  id: number;
  name: string;
  color: string;
  icon: string;
}

interface Profile {
  id: string;
  wallpaper_color: string;
}

type ViewState = 'HOME' | 'CAPTURE' | 'SUCCESS' | 'STATS' | 'SETTINGS' | 'FAIL' | 'MANUAL';

const CATEGORY_ICON_SIZE = 24;

const padDatePart = (value: number) => String(value).padStart(2, '0');

const toLocalISODate = (date: Date) =>
  `${date.getFullYear()}-${padDatePart(date.getMonth() + 1)}-${padDatePart(date.getDate())}`;

const getDefaultDateRange = () => {
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const targetMonth = start.getMonth() - 1;
  const lastDayOfTargetMonth = new Date(start.getFullYear(), targetMonth + 1, 0).getDate();

  // Clamp month-end dates, e.g. Mar 31 -> Feb 28/29
  start.setDate(Math.min(start.getDate(), lastDayOfTargetMonth));
  start.setMonth(targetMonth);

  return { start: toLocalISODate(start), end: toLocalISODate(today) };
};

const formatFilterDate = (iso: string) => {
  const [year, month, day] = iso.split('-').map(Number);
  if (!year || !month || !day) return iso;

  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
};

const ICON_MAP: Record<string, any> = {
  Utensils, Car, Monitor, MoreHorizontal, ShoppingBag, Coffee, Home, Zap, Heart, Gift,
  Briefcase, Gamepad2, Music, Plane, Dumbbell, Palette, DollarSign, Receipt
};

const getCategoryStyle = (category: string, categories: Category[] = []) => {
  const dynamicCat = categories.find(c => c.name.toLowerCase() === category?.toLowerCase());
  if (dynamicCat) {
    const Icon = ICON_MAP[dynamicCat.icon] || MoreHorizontal;
    // Map hex to tailwind-like bg if possible, or use inline style
    return {
      color: `text-[${dynamicCat.color}]`,
      hex: dynamicCat.color,
      bg: ``, // We'll use inline styles for better control
      icon: Icon,
      size: 24,
      isDynamic: true
    };
  }

  const normalized = category?.toLowerCase() || '';
  if (normalized.includes('food')) {
    return { color: 'text-green-400', hex: '#4ade80', bg: 'from-green-500/20 to-emerald-500/20', icon: Utensils, size: 24 };
  }
  if (normalized.includes('transportation')) {
    return { color: 'text-yellow-400', hex: '#facc15', bg: 'from-yellow-500/20 to-orange-500/20', icon: Car, size: 24 };
  }
  if (normalized.includes('computer')) {
    return { color: 'text-blue-400', hex: '#60a5fa', bg: 'from-blue-500/20 to-cyan-500/20', icon: Monitor, size: 24 };
  }
  return { color: 'text-gray-400', hex: '#94a3b8', bg: 'from-gray-500/20 to-slate-500/20', icon: MoreHorizontal, size: 24 };
};

export default function App() {
  const [session, setSession] = useState<any>(null);
  const [view, setView] = useState<ViewState>('HOME');
  const [isLoginView, setIsLoginView] = useState(true);
  const [isVerifyView, setIsVerifyView] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [currentTransaction, setCurrentTransaction] = useState<Transaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [dateFilter, setDateFilter] = useState(() => getDefaultDateRange());
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [focusedTransaction, setFocusedTransaction] = useState<Transaction | null>(null);
  const [showFullImage, setShowFullImage] = useState(false);
  const [isFullImageClosing, setIsFullImageClosing] = useState(false);
  const touchStart = useRef<{ x: number, y: number } | null>(null);

  useEffect(() => {
    // Check for hash parameters on mount (e.g. #type=signup or #type=recovery)
    const hash = window.location.hash;
    if (hash.includes('type=signup') || hash.includes('type=recovery')) {
      setIsVerifyView(true);
      // Clear hash to prevent re-triggering on refresh
      window.history.replaceState(null, '', window.location.pathname);
    }

    supabase.auth.getSession().then(({ data: { session } }: any) => {
      setSession(session);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event: string, session: any) => {
      setSession(session);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchTransactions = async () => {
    if (!session) return;
    setLoading(true);
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      const res = await fetch('/api/transactions', {
        headers: {
          'Authorization': `Bearer ${currentSession?.access_token}`
        }
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Fetch failed');
      setTransactions(data);
    } catch (err: any) {
      console.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchCategories = async () => {
    if (!session) return;
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      const res = await fetch('/api/categories', {
        headers: { 'Authorization': `Bearer ${currentSession?.access_token}` }
      });
      if (res.ok) setCategories(await res.json());
    } catch (err) { console.error(err); }
  };

  const fetchProfile = async () => {
    if (!session) return;
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      const res = await fetch('/api/profile', {
        headers: { 'Authorization': `Bearer ${currentSession?.access_token}` }
      });
      if (res.ok) setProfile(await res.json());
    } catch (err) { console.error(err); }
  };

  useEffect(() => {
    if (session) {
      setView('HOME');
      fetchTransactions();
      fetchCategories();
      fetchProfile();
    }
  }, [session]);

  useEffect(() => {
    if (session && view === 'HOME') {
      fetchTransactions();
    }
  }, [session, view]);

  const closeFullImage = () => {
    if (!showFullImage || isFullImageClosing) return;
    setIsFullImageClosing(true);
    setTimeout(() => {
      setShowFullImage(false);
      setIsFullImageClosing(false);
    }, 220);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStart.current) return;
    const deltaX = Math.abs(e.touches[0].clientX - touchStart.current.x);
    const deltaY = Math.abs(e.touches[0].clientY - touchStart.current.y);
    if (deltaX > 50 || deltaY > 50) {
      closeFullImage();
      touchStart.current = null;
    }
  };

  const handleDelete = async (id: number) => {
    if (window.confirm('Delete this record?')) {
      try {
        const res = await fetch(`/api/transactions/${id}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${session?.access_token}` }
        });
        if (res.ok) {
          setFocusedTransaction(null);
          fetchTransactions();
        } else {
          const data = await res.json();
          alert(data.error || 'Delete failed');
        }
      } catch (e) { alert('Connection error'); }
    }
  };

  const formatAmount = (amount: string | number) => {
    const num = typeof amount === 'string' ? parseFloat(amount) : amount;
    if (isNaN(num)) return '0';
    const rounded = Math.round(num * 100) / 100;
    return Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(2);
  };

  const handleGlobalTouchStart = (e: React.TouchEvent) => {
    if (view !== 'HOME' && view !== 'STATS') return;
    touchStart.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };

  const handleGlobalTouchMove = (e: React.TouchEvent) => {
    if (!touchStart.current) return;
    const deltaX = e.touches[0].clientX - touchStart.current.x;
    const deltaY = Math.abs(e.touches[0].clientY - touchStart.current.y);
    if (Math.abs(deltaX) > 80 && deltaY < 50) {
      if (deltaX < 0 && view === 'HOME') setView('STATS');
      else if (deltaX > 0 && view === 'STATS') setView('HOME');
      touchStart.current = null;
    }
  };

  if (!session) {
    return (
      <main className="relative w-screen h-screen bg-gray-900 overflow-hidden">
        <SmokeyBackground className="absolute inset-0" />
        <div className="relative z-10 flex items-center justify-center w-full h-full p-4 -translate-y-[10px]">
          {isVerifyView ? (
            <VerifyRedirect onFinish={() => {
              setIsVerifyView(false);
              setIsLoginView(true);
            }} />
          ) : isLoginView ? (
            <LoginForm onToggle={() => setIsLoginView(false)} />
          ) : (
            <SignUpForm onToggle={() => setIsLoginView(true)} />
          )}
        </div>
      </main>
    );
  }

  return (
    <div
      className="h-[100dvh] w-full max-w-md mx-auto bg-space-black relative overflow-hidden flex flex-col font-sans"
      onTouchStart={handleGlobalTouchStart}
      onTouchMove={handleGlobalTouchMove}
    >
      <SmokeyBackground color={profile?.wallpaper_color || '#1E40AF'} backdropBlurAmount="none" className="opacity-40" />

      <div
        className="bubble-glow w-64 h-64 top-[-10%] left-[-20%] animate-pulse-slow"
        style={{ backgroundColor: `${profile?.wallpaper_color || '#00f2ff'}1a` }}
      ></div>
      <div
        className="bubble-glow w-64 h-64 bottom-[10%] right-[-20%] animate-pulse-slow"
        style={{ backgroundColor: `${profile?.wallpaper_color || '#bc13fe'}1a` }}
      ></div>

      {view === 'HOME' && (
        <div className="animate-slide-in-left h-full w-full">
          <HomeView
            transactions={transactions}
            categories={categories}
            loading={loading}
            onNew={() => setView('CAPTURE')}
            onFocus={setFocusedTransaction}
            onSettings={() => setView('SETTINGS')}
            formatAmount={formatAmount}
            session={session}
            dateFilter={dateFilter}
            selectedCategories={selectedCategories}
            onApplyFilter={(start: string, end: string, cats: string[]) => {
              setDateFilter({ start, end });
              setSelectedCategories(cats);
            }}
            onResetFilter={() => {
              setDateFilter(getDefaultDateRange());
              setSelectedCategories([]);
            }}
          />
        </div>
      )}

      {view === 'STATS' && (
        <div className="animate-slide-in-right h-full w-full">
          <StatsView transactions={transactions} categories={categories} onBack={() => setView('HOME')} formatAmount={formatAmount} />
        </div>
      )}

      {view === 'SETTINGS' && (
        <div className="animate-slide-in-right h-full w-full">
          <SettingsView
            profile={profile}
            categories={categories}
            onBack={() => setView('HOME')}
            onLogout={() => supabase.auth.signOut()}
            onUpdateProfile={(p: any) => setProfile(p)}
            onUpdateCategories={() => fetchCategories()}
            onCategoryRenamed={(oldName: string, newName: string) => {
              setSelectedCategories(prev =>
                prev.map(name =>
                  name.toLowerCase() === oldName.toLowerCase() ? newName : name
                )
              );
              fetchTransactions();
            }}
            session={session}
          />
        </div>
      )}

      {view === 'CAPTURE' && (
        <CaptureView
          onBack={() => setView('HOME')}
          onSuccess={(data: any) => {
            setCurrentTransaction(data);
            setView('SUCCESS');
          }}
          onFail={() => setView('FAIL')}
          onManual={() => setView('MANUAL')}
          session={session}
        />
      )}

      {view === 'MANUAL' && (
        <ManualView
          onBack={() => setView('CAPTURE')}
          onSuccess={(data: any) => {
            setCurrentTransaction(data);
            setView('SUCCESS');
          }}
          categories={categories}
          session={session}
        />
      )}

      {view === 'SUCCESS' && (
        <SuccessView transaction={currentTransaction} categories={categories} onDone={() => setView('HOME')} formatAmount={formatAmount} />
      )}

      {view === 'FAIL' && (
        <FailView onRetry={() => setView('CAPTURE')} onBack={() => setView('HOME')} />
      )}

      {focusedTransaction && (() => {
        const style = getCategoryStyle(focusedTransaction.category, categories);
        const Icon = style.icon;
        return (
          <div onClick={() => { setFocusedTransaction(null); setShowFullImage(false); }} className="absolute inset-0 z-[100] flex items-center justify-center p-6 backdrop-blur-md bg-black/60 transition-all cursor-pointer">
            {showFullImage && focusedTransaction.image_url && (
              <div onClick={(e) => { e.stopPropagation(); closeFullImage(); }} onTouchStart={handleTouchStart} onTouchMove={handleTouchMove} className={`fixed inset-0 z-[200] bg-black/80 flex items-center justify-center cursor-zoom-out ${isFullImageClosing ? 'image-lightbox-hide' : 'image-lightbox-show'}`}>
                <img src={focusedTransaction.image_url} className={`w-full h-full object-contain max-w-[95vw] max-h-[95vh] ${isFullImageClosing ? 'image-content-hide' : 'image-content-show'}`} alt="Full Receipt" />
                <button onClick={(e) => { e.stopPropagation(); closeFullImage(); }} className="absolute top-8 right-8 p-3 bg-white/10 backdrop-blur-xl rounded-full border border-white/20 text-white"><X size={24} /></button>
              </div>
            )}
            <div onClick={(e) => e.stopPropagation()} className="w-full glass-card p-6 animate-in zoom-in-95 duration-200 cursor-default border-white/10">
              <div className="flex flex-col items-center text-center mb-6">
                {focusedTransaction.image_url ? (
                  <div onClick={() => setShowFullImage(true)} className="w-full mb-6 rounded-2xl overflow-hidden border border-white/10 glass-card h-40 cursor-zoom-in group relative">
                    <img src={focusedTransaction.image_url} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" alt="Receipt" />
                  </div>
                ) : (
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center border border-white/10 mb-4`}
                    style={{ backgroundColor: style.isDynamic ? `${style.hex}33` : undefined }}
                  >
                    <Icon size={style.size} className={style.color} style={{ color: style.isDynamic ? style.hex : undefined }} />
                  </div>
                )}
                <h2 className="text-2xl font-black text-white leading-tight">{focusedTransaction.company}</h2>
                <p className={`${style.color} text-xs font-bold uppercase tracking-widest mt-1`} style={{ color: style.isDynamic ? style.hex : undefined }}>{focusedTransaction.category}</p>
              </div>
              <div className="space-y-4 mb-10">
                <div className="flex justify-between items-center py-3 border-b border-white/5">
                  <span className="text-white/40 text-xs font-bold uppercase">Amount</span>
                  <span className="text-2xl font-black text-white neon-text whitespace-nowrap">RM {formatAmount(focusedTransaction.amount)}</span>
                </div>
                <div className="flex justify-between items-center py-3 border-b border-white/5">
                  <span className="text-white/40 text-xs font-bold uppercase">Date</span>
                  <span className="text-white/80 font-bold">{focusedTransaction.date} {focusedTransaction.time && <span className="ml-2 text-neon-blue/60">{focusedTransaction.time}</span>}</span>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <button onClick={() => setFocusedTransaction(null)} className="flex items-center justify-center gap-2 py-4 bg-white/5 border border-white/10 rounded-2xl text-white font-bold active:scale-95 transition-all"><ArrowLeftCircle size={20} /> BACK</button>
                <button onClick={() => handleDelete(focusedTransaction.id)} className="flex items-center justify-center gap-2 py-4 bg-red-500/10 border border-red-500/30 rounded-2xl text-red-400 font-bold active:scale-95 transition-all"><Trash2 size={20} /> DELETE</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function HomeView({
  transactions,
  categories,
  loading,
  onNew,
  onFocus,
  onSettings,
  formatAmount,
  session,
  dateFilter,
  selectedCategories,
  onApplyFilter,
  onResetFilter,
}: any) {
  const userName = session?.user?.user_metadata?.full_name || session?.user?.email?.split('@')[0] || 'User';
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isFilterClosing, setIsFilterClosing] = useState(false);
  const closeTimer = useRef<number | null>(null);

  useEffect(() => () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
  }, []);

  const openFilter = () => {
    setIsFilterClosing(false);
    setIsFilterOpen(true);
  };

  const closeFilter = () => {
    if (isFilterClosing) return;

    setIsFilterClosing(true);
    closeTimer.current = window.setTimeout(() => {
      setIsFilterOpen(false);
      setIsFilterClosing(false);
      closeTimer.current = null;
    }, 220);
  };

  const filteredTransactions = useMemo(() => {
    const selected = new Set(selectedCategories.map((c: string) => c.toLowerCase()));

    return transactions.filter((t: any) => {
      if (!t.date || t.date < dateFilter.start || t.date > dateFilter.end) return false;
      if (selected.size > 0 && !selected.has((t.category || '').toLowerCase())) return false;
      return true;
    });
  }, [transactions, dateFilter.start, dateFilter.end, selectedCategories]);

  const defaultRange = getDefaultDateRange();
  const isFilterActive =
    selectedCategories.length > 0 ||
    dateFilter.start !== defaultRange.start ||
    dateFilter.end !== defaultRange.end;

  return (
    <div className="relative flex flex-col h-full z-10">
      <header className="safe-top px-6 pt-[74px] pb-6 shrink-0">
        <div className="flex justify-between items-end">
          <div>
            <p className="text-neon-blue text-xs font-bold tracking-[0.2em] uppercase mb-1 translate-y-[15px]">Hello {userName},</p>
            <h1 className="text-4xl font-black tracking-tight translate-y-[13px]">Activity</h1>
          </div>
          <div className="flex gap-2">
            <button
              onClick={openFilter}
              aria-label="Filter transactions"
              className="p-3 glass-card rounded-2xl active:scale-95 transition-all border-white/10 translate-y-[15px] relative"
            >
              <SlidersHorizontal className={isFilterActive ? 'text-neon-blue' : 'text-gray-400'} size={20} />
              {selectedCategories.length > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-neon-blue text-black text-[10px] font-black flex items-center justify-center">
                  {selectedCategories.length}
                </span>
              )}
            </button>
            <button onClick={onSettings} className="p-3 glass-card rounded-2xl active:scale-95 transition-all border-white/10 translate-y-[15px]"><Settings className="text-gray-400" size={20} /></button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-2">
        {loading ? (
          <div className="flex justify-center items-center h-full"><div className="w-12 h-12 border-4 border-neon-blue/20 border-t-neon-blue rounded-full animate-spin"></div></div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-widest text-white/50">
                  {formatFilterDate(dateFilter.start)} – {formatFilterDate(dateFilter.end)}
                </p>
                {selectedCategories.length > 0 && (
                  <p className="text-[9px] font-bold uppercase tracking-widest text-white/25 mt-1">
                    {selectedCategories.length} {selectedCategories.length === 1 ? 'category' : 'categories'}
                  </p>
                )}
              </div>
              {isFilterActive && (
                <button
                  onClick={onResetFilter}
                  className="text-[10px] font-black uppercase tracking-widest text-neon-blue/80 active:scale-95 transition-all"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="space-y-4 pb-10">
              {filteredTransactions.length > 0 ? filteredTransactions.map((t: any) => {
                const style = getCategoryStyle(t.category, categories);
                const Icon = style.icon;
                return (
                  <div key={t.id} onClick={() => onFocus(t)} className="glass-card p-5 group hover:bg-white/10 transition-all border-white/5 cursor-pointer active:scale-[0.98]">
                    <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-12 h-12 rounded-2xl flex items-center justify-center border border-white/10 ${style.bg}`}
                          style={{ backgroundColor: style.isDynamic ? `${style.hex}33` : undefined }}
                        >
                          <Icon size={style.size} className={style.color} style={{ color: style.isDynamic ? style.hex : undefined }} />
                        </div>
                        <div>
                          <p className="font-bold text-white text-lg leading-tight">{t.company}</p>
                          <p
                            className={`text-xs font-medium tracking-wide ${style.color}`}
                            style={{ color: style.isDynamic ? style.hex : undefined }}
                          >{t.category}</p>
                        </div>
                      </div>
                      <p className="text-xl font-black text-white neon-text whitespace-nowrap">RM {formatAmount(t.amount)}</p>
                    </div>
                    <div className="text-[10px] uppercase tracking-widest font-bold text-white/30 flex gap-2">
                      <span>{t.date}</span>
                      {t.time && <span className="text-neon-blue/50">• {t.time}</span>}
                    </div>
                  </div>
                );
              }) : (
                <div className="glass-card p-8 flex flex-col items-center justify-center border-white/5 mt-4">
                  <Calendar size={32} className="text-white/60 mb-3" />
                  <p className="text-xs font-bold uppercase tracking-widest text-white/40 text-center">No transactions in this range</p>
                  <button
                    onClick={() => setIsFilterOpen(true)}
                    className="mt-4 text-[10px] font-black uppercase tracking-widest text-neon-blue active:scale-95 transition-all"
                  >
                    Adjust filter
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </main>

      <footer className="safe-bottom px-6 shrink-0 py-4">
        <button onClick={onNew} className="w-full h-16 bg-white text-black rounded-[2rem] font-black text-lg flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(255,255,255,0.2)] active:scale-95 transition-all"><Plus size={24} strokeWidth={3} /> SCAN RECEIPT</button>
      </footer>

      {isFilterOpen && (
        <FilterSheet
          categories={categories}
          transactions={transactions}
          initialStart={dateFilter.start}
          initialEnd={dateFilter.end}
          initialCategories={selectedCategories}
          isClosing={isFilterClosing}
          onApply={(start: string, end: string, cats: string[]) => {
            onApplyFilter(start, end, cats);
            closeFilter();
          }}
          onReset={() => {
            onResetFilter();
            closeFilter();
          }}
          onClose={closeFilter}
        />
      )}
    </div>
  );
}

function FilterSheet({
  categories,
  transactions,
  initialStart,
  initialEnd,
  initialCategories,
  isClosing,
  onApply,
  onReset,
  onClose,
}: any) {
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const [selected, setSelected] = useState<string[]>(initialCategories);

  const categoryOptions = useMemo(() => {
    const names = new Map<string, string>();

    categories.forEach((c: any) => {
      if (c?.name) names.set(c.name.toLowerCase(), c.name);
    });

    transactions.forEach((t: any) => {
      if (t?.category && !names.has(t.category.toLowerCase())) {
        names.set(t.category.toLowerCase(), t.category);
      }
    });

    return Array.from(names.values()).sort((a, b) => a.localeCompare(b));
  }, [categories, transactions]);

  const isSelected = (name: string) =>
    selected.some((c) => c.toLowerCase() === name.toLowerCase());

  const toggleCategory = (name: string) => {
    setSelected((prev) =>
      prev.some((c) => c.toLowerCase() === name.toLowerCase())
        ? prev.filter((c) => c.toLowerCase() !== name.toLowerCase())
        : [...prev, name]
    );
  };

  const rangeInvalid = !start || !end || start > end;

  return (
    <div
      className="absolute inset-0 z-[150] flex flex-col justify-end"
      onClick={onClose}
      onTouchStart={(e) => e.stopPropagation()}
      onTouchMove={(e) => e.stopPropagation()}
    >
      <div
        className={`absolute inset-0 bg-black/70 backdrop-blur-sm transition-opacity duration-200 ${isClosing ? 'opacity-0' : 'opacity-100'
          }`}
      />

      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative glass-card rounded-t-[2rem] rounded-b-none border-white/10 p-6 safe-bottom max-h-[85%] overflow-y-auto ${isClosing ? 'animate-slide-down' : 'animate-slide-up'
          }`}
      >
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-black text-white">Filter Activity</h2>
          <button
            onClick={onClose}
            aria-label="Close filter"
            className="p-2 rounded-xl bg-white/5 border border-white/10 text-white/60 active:scale-95"
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40 mb-2">Date range</p>
        <div className="flex gap-3">
          <label className="flex-1 glass-card border-white/5 p-1 rounded-2xl">
            <span className="block text-[9px] font-bold uppercase tracking-widest text-white/30 px-2 pt-2">From</span>
            <input
              type="date"
              value={start}
              onChange={(e) => setStart(e.target.value)}
              className="w-full bg-transparent text-white text-sm font-bold p-2 pt-0 outline-none [color-scheme:dark]"
            />
          </label>
          <label className="flex-1 glass-card border-white/5 p-1 rounded-2xl">
            <span className="block text-[9px] font-bold uppercase tracking-widest text-white/30 px-2 pt-2">To</span>
            <input
              type="date"
              value={end}
              onChange={(e) => setEnd(e.target.value)}
              className="w-full bg-transparent text-white text-sm font-bold p-2 pt-0 outline-none [color-scheme:dark]"
            />
          </label>
        </div>
        {rangeInvalid && (
          <p className="text-[10px] font-bold text-red-400 mt-2">End date must be on or after the start date.</p>
        )}

        <div className="flex items-center justify-between mt-5 mb-2">
          <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">Categories</p>
          {selected.length > 0 && (
            <button
              onClick={() => setSelected([])}
              className="text-[10px] font-black uppercase tracking-widest text-neon-blue/80 active:scale-95"
            >
              All
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2 mb-6">
          {categoryOptions.map((name) => {
            const style = getCategoryStyle(name, categories);
            const Icon = style.icon;
            const active = isSelected(name);

            return (
              <button
                key={name}
                onClick={() => toggleCategory(name)}
                className={`flex items-center gap-2 px-3 py-2 rounded-2xl border text-xs font-bold transition-all active:scale-95 ${active
                  ? 'border-neon-blue/40 bg-neon-blue/15 text-white'
                  : 'border-white/10 bg-white/5 text-white/60'
                  }`}
              >
                <Icon
                  size={14}
                  className={style.color}
                  style={{ color: style.isDynamic ? style.hex : undefined }}
                />
                {name}
              </button>
            );
          })}
        </div>

        {categoryOptions.length === 0 && (
          <p className="text-xs text-white/40 mb-6">No categories yet.</p>
        )}

        <div className="flex gap-3">
          <button
            onClick={onReset}
            className="flex-1 h-14 bg-white/5 border border-white/10 rounded-2xl text-white font-black text-sm active:scale-95 transition-all"
          >
            RESET
          </button>
          <button
            onClick={() => onApply(start, end, selected)}
            disabled={rangeInvalid}
            className="flex-[2] h-14 bg-neon-blue text-black rounded-2xl font-black text-sm active:scale-95 transition-all disabled:opacity-40"
          >
            APPLY FILTER
          </button>
        </div>
      </div>
    </div>
  );
}

function CaptureView({ onBack, onSuccess, onFail, onManual, session }: any) {
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: any) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onloadend = () => setPreviewUrl(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleUpload = async () => {
    if (!selectedImage) return;
    setIsProcessing(true);
    const formData = new FormData();
    formData.append('image', selectedImage);
    try {
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
        headers: { 'Authorization': `Bearer ${session?.access_token}` }
      });
      const data = await response.json();
      if (response.ok) {
        onSuccess(data);
      } else {
        if (data.is_receipt === false) {
          onFail();
        } else {
          alert(data.aiError || data.error || 'Processing Failed');
        }
      }
    } catch (err) { alert('Network Error'); }
    finally { setIsProcessing(false); }
  };

  return (
    <div className="flex flex-col h-full z-10">
      <header className="safe-top p-6 flex items-center justify-between shrink-0">
        <button onClick={onBack} className="p-3 glass-card !rounded-2xl border-white/5 translate-y-[15px]"><ArrowLeft size={20} /></button>
        <div className="w-12"></div>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center p-6 min-h-0">
        {!previewUrl && (
          <p className="text-xs font-black tracking-[0.3em] text-white/40 uppercase mb-8 text-center">Choose Upload Option</p>
        )}
        <div className="w-full aspect-[3/4] glass-card overflow-hidden relative border-white/10 p-2">
          {previewUrl ? (
            <div className="w-full h-full relative group">
              <img src={previewUrl} className="w-full h-full object-cover rounded-[2rem]" />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent rounded-[2rem]"></div>
              <button onClick={() => { setSelectedImage(null); setPreviewUrl(null); }} className="absolute top-4 right-4 p-3 bg-black/50 backdrop-blur-xl rounded-2xl border border-white/10"><X size={20} /></button>
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-6">
              <button onClick={() => fileInputRef.current?.click()} className="flex flex-col items-center gap-2 group">
                <div className="text-center">
                  <p className="text-[10px] font-bold text-white uppercase tracking-widest opacity-40 group-hover:opacity-100 transition-opacity">Camera</p>
                </div>
                <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center border border-white/10 group-active:scale-95 transition-all">
                  <Camera size={28} className="text-neon-blue" />
                </div>
              </button>

              <div className="w-24 h-px bg-white/5"></div>

              <button onClick={() => galleryInputRef.current?.click()} className="flex flex-col items-center gap-2 group">
                <div className="text-center">
                  <p className="text-[10px] font-bold text-white uppercase tracking-widest opacity-40 group-hover:opacity-100 transition-opacity">Gallery</p>
                </div>
                <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center border border-white/10 group-active:scale-95 transition-all">
                  <Upload size={28} className="text-neon-blue" />
                </div>
              </button>

              <div className="w-24 h-px bg-white/5"></div>

              <button onClick={onManual} className="flex flex-col items-center gap-2 group">
                <div className="text-center">
                  <p className="text-[10px] font-bold text-white uppercase tracking-widest opacity-40 group-hover:opacity-100 transition-opacity">Manual</p>
                </div>
                <div className="w-16 h-16 rounded-full bg-white/5 flex items-center justify-center border border-white/10 group-active:scale-95 transition-all">
                  <Plus size={28} className="text-neon-blue" />
                </div>
              </button>
            </div>
          )}
          {isProcessing && (
            <div className="absolute inset-0 z-20 pointer-events-none">
              <div className="w-full h-1 bg-neon-blue shadow-[0_0_20px_#00f2ff] animate-scan"></div>
            </div>
          )}
        </div>
        <input type="file" accept="image/*" capture="environment" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
        <input type="file" accept="image/*" ref={galleryInputRef} onChange={handleFileChange} className="hidden" />
      </main>

      <footer className="safe-bottom px-6 shrink-0 py-4">
        {selectedImage && (
          <button onClick={handleUpload} disabled={isProcessing} className="w-full h-16 bg-neon-blue text-black rounded-[2rem] font-black text-lg flex items-center justify-center gap-3 shadow-[0_0_40px_rgba(0,242,255,0.3)] disabled:opacity-50 transition-all">
            {isProcessing ? (
              <span className="flex items-center gap-3"><div className="w-5 h-5 border-2 border-black/20 border-t-black rounded-full animate-spin"></div> ANALYZING...</span>
            ) : (
              <><Sparkles size={20} /> PROCESS RECEIPT</>
            )}
          </button>
        )}
      </footer>
      <style>{`
        @keyframes scan {
          0%, 100% { top: 0%; }
          50% { top: 100%; transform: translateY(-100%); }
        }
        .animate-scan {
           position: absolute;
           animation: scan 2s ease-in-out infinite;
        }
      `}</style>
    </div>
  );
}

function SuccessView({ transaction, categories, onDone, formatAmount }: any) {
  if (!transaction) return null;
  const style = getCategoryStyle(transaction.category, categories);
  return (
    <div className="flex flex-col h-full z-10">
      <main className="flex-1 px-8 flex flex-col items-center justify-center text-center">
        <div className="w-24 h-24 rounded-full flex items-center justify-center mb-8 border border-neon-blue/30 bg-neon-blue/10"><CheckCircle2 size={48} className="text-neon-blue" /></div>
        <h1 className="text-3xl font-black mb-8">Transaction Added</h1>

        <div className="w-full glass-card p-6 space-y-4 border-white/10 text-left mt-4">
          <div className="flex justify-between items-center"><span className="text-white/50 text-xs font-bold uppercase text-left">Vendor</span><span className="font-black text-white text-lg text-right">{transaction.company}</span></div>
          <div className="flex justify-between items-center">
            <span className="text-white/50 text-xs font-bold uppercase text-left">Category</span>
            <span
              className={`${style.isDynamic ? '' : style.bg} ${style.color} px-3 py-1 rounded-full text-[10px] font-black uppercase text-right`}
              style={{ backgroundColor: style.isDynamic ? `${style.hex}33` : undefined, color: style.isDynamic ? style.hex : undefined }}
            >{transaction.category}</span>
          </div>
          <div className="pt-4 border-t border-white/5 flex justify-between items-center"><span className="text-white/30 text-[10px] uppercase font-black">Total</span><span className="text-3xl font-black text-white neon-text">RM {formatAmount(transaction.amount)}</span></div>
        </div>
      </main>
      <footer className="safe-bottom px-6 shrink-0 py-4"><button onClick={onDone} className="w-full h-16 bg-white/10 border border-white/10 text-white rounded-[2rem] font-black text-lg flex items-center justify-center gap-3">CLOSE LOG <ArrowRight size={20} /></button></footer>
    </div>
  );
}

function ManualView({ onBack, onSuccess, categories, session }: any) {
  const [company, setCompany] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]);
  const [time, setTime] = useState(new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));
  const [category, setCategory] = useState("");
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Set initial category from user categories if available
  useEffect(() => {
    if (categories && categories.length > 0 && !category) {
      setCategory(categories[0].name);
    } else if (!category) {
      setCategory("Others");
    }
  }, [categories]);

  const handleFileChange = (e: any) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedImage(file);
      const reader = new FileReader();
      reader.onloadend = () => setPreviewUrl(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!company || !amount || !date || !time || !category) return;
    setIsSubmitting(true);

    const formData = new FormData();
    formData.append('company', company);
    formData.append('amount', amount);
    formData.append('date', date);
    formData.append('time', time);
    formData.append('category', category);
    if (selectedImage) {
      formData.append('image', selectedImage);
    }

    try {
      const response = await fetch('/api/transactions/manual', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${session?.access_token}`
          // Note: Do not set Content-Type header when sending FormData
        },
        body: formData
      });
      const data = await response.json();
      if (response.ok) {
        onSuccess(data);
      } else {
        alert(data.error || 'Failed to add transaction');
      }
    } catch (err) { alert('Network Error'); }
    finally { setIsSubmitting(false); }
  };

  return (
    <div className="flex flex-col h-full z-10">
      <header className="safe-top p-6 flex items-center justify-between shrink-0">
        <button onClick={onBack} className="p-3 glass-card !rounded-2xl border-white/5 translate-y-[15px]"><ArrowLeft size={20} /></button>
        <p className="text-s font-black tracking-[0.3em] text-white/40 uppercase translate-y-[15px]">Manual Entry</p>
        <div className="w-12"></div>
      </header>

      <main className="flex-1 overflow-y-auto px-6 py-2">
        <form onSubmit={handleSubmit} className="space-y-5 pb-10">
          <div className="space-y-3">
            <div className="glass-card py-2.5 px-4 border-white/5 space-y-1">
              <label className="text-[10px] font-black uppercase text-white/30 tracking-widest">Company / Vendor</label>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Where did you spend?"
                required
                className="w-full bg-transparent text-white font-bold outline-none placeholder:text-white/20"
              />
            </div>

            <div className="glass-card py-2.5 px-4 border-white/5 space-y-0.5">
              <label className="text-[10px] font-black uppercase text-white/30 tracking-widest">Amount (RM)</label>
              <input
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                required
                className="w-full bg-transparent text-white text-3xl font-black outline-none placeholder:text-white/10"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="glass-card py-2.5 px-4 border-white/5 space-y-1">
                <label className="text-[10px] font-black uppercase text-white/30 tracking-widest">Date</label>
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  required
                  className="w-full bg-transparent text-white font-bold outline-none [color-scheme:dark]"
                />
              </div>
              <div className="glass-card py-2.5 px-4 border-white/5 space-y-1">
                <label className="text-[10px] font-black uppercase text-white/30 tracking-widest">Time</label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  required
                  className="w-full bg-transparent text-white font-bold outline-none [color-scheme:dark]"
                />
              </div>
            </div>

            <div className="glass-card py-2.5 px-4 border-white/5 space-y-1 relative">
              <label className="text-[10px] font-black uppercase text-white/30 tracking-widest">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-transparent text-white font-bold outline-none appearance-none"
              >
                {categories.length > 0 ? (
                  categories.map((cat: any) => (
                    <option key={cat.id} value={cat.name} className="bg-[#0a0a0a]">{cat.name}</option>
                  ))
                ) : (
                  <>
                    <option value="Food" className="bg-[#0a0a0a]">Food</option>
                    <option value="Transportation" className="bg-[#0a0a0a]">Transportation</option>
                    <option value="Computer" className="bg-[#0a0a0a]">Computer</option>
                    <option value="Others" className="bg-[#0a0a0a]">Others</option>
                  </>
                )}
              </select>
              <div className="absolute right-4 bottom-3 pointer-events-none text-white/40">
                <ChevronDown size={18} />
              </div>
            </div>

            {/* Image Upload Section (Optional) - Now at bottom and more compact */}
            <div className="glass-card py-2.5 px-4 border-white/5 space-y-2">
              <label className="text-[10px] font-black uppercase text-white/30 tracking-widest block">Receipt Image (Optional)</label>
              <div
                onClick={() => fileInputRef.current?.click()}
                className="w-full h-20 rounded-2xl border-2 border-dashed border-white/10 flex flex-col items-center justify-center cursor-pointer hover:bg-white/5 transition-all overflow-hidden relative"
              >
                {previewUrl ? (
                  <img src={previewUrl} className="w-full h-full object-cover" />
                ) : (
                  <div className="flex items-center gap-3">
                    <Camera size={20} className="text-white/20" />
                    <p className="text-[10px] font-bold text-white/40 uppercase tracking-widest">Tap to add photo</p>
                  </div>
                )}
                {previewUrl && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setSelectedImage(null); setPreviewUrl(null); }}
                    className="absolute top-1 right-1 p-1.5 bg-black/60 rounded-xl border border-white/10"
                  >
                    <X size={14} className="text-white" />
                  </button>
                )}
              </div>
              <input type="file" accept="image/*" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
            </div>
          </div>
        </form>
      </main>

      <footer className="safe-bottom px-6 shrink-0 py-4">
        <button
          onClick={handleSubmit}
          disabled={isSubmitting || !company || !amount}
          className="w-full h-16 bg-white text-black rounded-[2rem] font-black text-lg flex items-center justify-center gap-3 shadow-[0_0_30px_rgba(255,255,255,0.2)] disabled:opacity-50 active:scale-95 transition-all"
        >
          {isSubmitting ? <div className="w-6 h-6 border-4 border-black/20 border-t-black rounded-full animate-spin"></div> : <><Save size={24} /> SAVE TRANSACTION</>}
        </button>
      </footer>
    </div>
  );
}

function StatsView({ transactions, categories, onBack, formatAmount }: any) {
  const [selectedMonth, setSelectedMonth] = useState<number | 'ALL'>(new Date().getMonth());
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const filteredTransactions = transactions.filter((t: any) => {
    if (t.aiError) return false;
    if (!t.date) return false;
    const [year, month] = t.date.split('-').map(Number);

    const yearMatches = year === selectedYear;
    const monthMatches = selectedMonth === 'ALL' || (month - 1) === selectedMonth;

    return yearMatches && monthMatches;
  });

  const totalAmount = filteredTransactions.reduce((sum: number, t: any) => sum + parseFloat(t.amount || '0'), 0);
  const categoryTotals: any = {};
  filteredTransactions.forEach((t: any) => { categoryTotals[t.category] = (categoryTotals[t.category] || 0) + parseFloat(t.amount || '0'); });
  const categoryStats = Object.entries(categoryTotals).map(([name, amount]: any) => ({
    name,
    amount,
    percentage: totalAmount > 0 ? (amount / totalAmount) * 100 : 0,
    style: getCategoryStyle(name, categories)
  })).sort((a, b) => b.amount - a.amount);

  // Donut chart calculations
  let currentOffset = 0;
  const radius = 85;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="flex flex-col h-full z-10">
      <header className="safe-top p-6 flex items-center justify-center shrink-0"><p className="text-s font-black tracking-[0.3em] text-white/40 uppercase translate-y-[25px]">Spendings Summary</p></header>
      <main className="flex-1 overflow-y-auto px-6 py-2">
        <div className="flex flex-col items-center mb-10">

          {/* Month/Year Filter */}
          <div className="w-full flex gap-3 mb-8">
            <div className="flex-1 glass-card p-1 border-white/5 relative translate-y-[12px]">
              <select
                value={selectedMonth}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedMonth(val === 'ALL' ? 'ALL' : parseInt(val));
                }}
                className="w-full bg-transparent text-white text-sm font-bold p-3 outline-none appearance-none"
              >
                <option value="ALL" className="bg-[#0a0a0a] text-white">All Months</option>
                {months.map((m, i) => (
                  <option key={m} value={i} className="bg-[#0a0a0a] text-white">{m}</option>
                ))}
              </select>
              <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-white/40">
                <ChevronDown size={16} />
              </div>
            </div>
            <div className="w-28 glass-card p-1 border-white/5 translate-y-[12px]">
              <input
                type="number"
                value={selectedYear}
                onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                className="w-full bg-transparent text-white text-sm font-bold p-3 outline-none"
                placeholder="Year"
              />
            </div>
          </div>

          {/* Donut Chart */}
          <div className="relative w-64 h-64 mb-8 flex items-center justify-center translate-y-[10px]">
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 200 200">
              <circle
                cx="100"
                cy="100"
                r={radius}
                stroke="currentColor"
                strokeWidth="10"
                fill="transparent"
                className="text-white/5"
              />
              {categoryStats.map((stat, i) => {
                const strokeDasharray = `${(stat.percentage * circumference) / 100} ${circumference}`;
                const strokeDashoffset = - (currentOffset * circumference) / 100;
                currentOffset += stat.percentage;
                return (
                  <circle
                    key={i}
                    cx="100"
                    cy="100"
                    r={radius}
                    stroke={stat.style.hex}
                    strokeWidth="10"
                    strokeDasharray={strokeDasharray}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="transparent"
                    className="transition-all duration-1000 ease-out"
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <p className="text-white/40 text-[10px] font-black uppercase tracking-widest">Total Spent</p>
              <p className="text-3xl font-black text-white neon-text mt-1">RM {formatAmount(totalAmount)}</p>
            </div>
          </div>

          <div className="w-full space-y-3">
            {categoryStats.length > 0 ? categoryStats.map((stat, i) => {
              const Icon = stat.style.icon;
              return (
                <div key={i} className="glass-card p-4 flex items-center justify-between border-white/5">
                  <div className="flex items-center gap-4">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center bg-white/5 ${stat.style.color}`}
                      style={{ color: stat.style.isDynamic ? stat.style.hex : undefined }}
                    >
                      <Icon size={20} />
                    </div>
                    <div>
                      <p className="font-bold text-white capitalize">{stat.name}</p>
                      <p className="text-[10px] text-white/40 font-black uppercase">{stat.percentage.toFixed(1)}% Usage</p>
                    </div>
                  </div>
                  <p className="text-lg font-black text-white">RM {formatAmount(stat.amount)}</p>
                </div>
              );
            }) : (
              <div className="glass-card p-8 flex flex-col items-center justify-center border-white/5 opacity-50">
                <Calendar size={32} className="text-white mb-3" />
                <p className="text-xs font-bold uppercase tracking-widest text-white/40">No records found</p>
              </div>
            )}
          </div>
        </div>
      </main>
      <footer className="safe-bottom px-6 shrink-0 py-4"><button onClick={onBack} className="w-full h-16 bg-white/10 border border-white/10 text-white rounded-[2rem] font-black text-lg flex items-center justify-center gap-3"><ArrowLeft size={20} /> RETURN TO LOG</button></footer>
    </div>
  );
}

function SettingsView({ profile, categories, onBack, onLogout, onUpdateProfile, onUpdateCategories, onCategoryRenamed, session }: any) {
  const [newCatName, setNewCatName] = useState("");
  const [newCatColor, setNewCatColor] = useState("#00f2ff");
  const [newCatIcon, setNewCatIcon] = useState("ShoppingBag");
  const [isAdding, setIsAdding] = useState(false);

   // Edit category modal state (null = closed)
  const [editState, setEditState] = useState<{
    id: number;
    originalName: string;
    originalColor: string;
    originalIcon: string;
    name: string;
    color: string;
    icon: string;
    error: string;
    saving: boolean;
  } | null>(null);

  const colors = [
    "#00f2ff", // cyan
    "#bc13fe", // purple
    "#4ade80", // green
    "#facc15", // yellow
    "#60a5fa", // blue
    "#f87171", // red
    "#fb923c", // orange
    "#a78bfa", // violet
    "#a3e635", // lime      
    "#2dd4bf", // teal     
    "#6366f1", // indigo    
    "#f472b6", // pink      
    "#b45309", // brown     
    "#94a3b8", // slate    
  ];
  const wallpaperColors = ["#1E40AF", "#4C1D95", "#064E3B", "#7C2D12", "#000000", "#111827"];
  const icons = Object.keys(ICON_MAP);

  const handleUpdateWallpaper = async (color: string) => {
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: {
        'Authorization': `Bearer ${session?.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ wallpaper_color: color })
    });
    if (res.ok) onUpdateProfile(await res.json());
  };

  const handleAddCategory = async () => {
    if (!newCatName) return;
    setIsAdding(true);
    const res = await fetch('/api/categories', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${session?.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ name: newCatName, color: newCatColor, icon: newCatIcon })
    });
    if (res.ok) {
      setNewCatName("");
      onUpdateCategories();
    } else {
      const data = await res.json();
      alert(data.error || 'Failed to add category');
    }
    setIsAdding(false);
  };

  const handleDeleteCategory = async (id: number) => {
    if (window.confirm('Delete this category?')) {
      const res = await fetch(`/api/categories/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${session?.access_token}` }
      });
      if (res.ok) onUpdateCategories();
    }
  };

  const openEditCategory = (cat: any) => {
    setEditState({
      id: cat.id,
      originalName: cat.name,
      originalColor: cat.color,
      originalIcon: cat.icon,
      name: cat.name,
      color: cat.color,
      icon: cat.icon,
      error: "",
      saving: false,
    });
  };

  const closeEditCategory = () => {
    setEditState(prev => (prev?.saving ? prev : null));
  };

  const handleUpdateCategory = async () => {
    if (!editState || editState.saving) return;

    const trimmedName = editState.name.trim();
    if (!trimmedName) {
      setEditState(prev => prev && { ...prev, error: "Category name is required." });
      return;
    }

    setEditState(prev => prev && { ...prev, saving: true, error: "" });

    try {
      const res = await fetch(`/api/categories/${editState.id}`, {
        method: 'PATCH',
        headers: {
          'Authorization': `Bearer ${session?.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          name: trimmedName,
          color: editState.color,
          icon: editState.icon
        })
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setEditState(prev => prev && {
          ...prev,
          saving: false,
          error: data.error || 'Failed to update category'
        });
        return;
      }

      const oldName = editState.originalName;
      setEditState(null);
      onUpdateCategories();
      if (oldName !== trimmedName) onCategoryRenamed?.(oldName, trimmedName);
    } catch (e) {
      setEditState(prev => prev && {
        ...prev,
        saving: false,
        error: 'Connection error'
      });
    }
  };

  return (
     <div className="relative flex flex-col h-full z-10">
      <header className="safe-top p-6 flex items-center justify-between shrink-0">
        <button onClick={onBack} className="p-3 glass-card !rounded-2xl border-white/5 translate-y-[15px]"><ArrowLeft size={20} /></button>
        <p className="text-s font-black tracking-[0.3em] text-white/40 uppercase translate-y-[15px]">Settings</p>
        <div className="w-12"></div>
      </header>
      <main className="flex-1 overflow-y-auto px-6 py-2 space-y-10">

        {/* Wallpaper Section */}
        <section>
          <p className="text-xs font-bold text-white/40 uppercase tracking-widest mb-4">Background Theme</p>
          <div className="flex flex-wrap justify-center gap-3 pb-2">
            {wallpaperColors.map(color => (
              <button
                key={color}
                onClick={() => handleUpdateWallpaper(color)}
                className={`w-10 h-10 rounded-full border-2 transition-all ${profile?.wallpaper_color === color ? 'border-white scale-110 shadow-[0_0_15px_rgba(255,255,255,0.3)]' : 'border-white/10'}`}
                style={{ backgroundColor: color }}
              />
            ))}
          </div>
        </section>

        {/* Categories Section */}
        <section className="space-y-6">
          <div className="flex justify-between items-center">
            <p className="text-xs font-bold text-white/40 uppercase tracking-widest">Categories Editor</p>
          </div>
          <div className="space-y-3">
            {categories.map((cat: any) => {
              const Icon = ICON_MAP[cat.icon] || MoreHorizontal;
              return (
                <div
                  key={cat.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openEditCategory(cat)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openEditCategory(cat);
                    }
                  }}
                  aria-label={`Edit ${cat.name}`}
                  className="glass-card p-4 flex items-center justify-between border-white/5 cursor-pointer active:scale-[0.98] transition-transform"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/5" style={{ color: cat.color }}>
                      <Icon size={20} />
                    </div>
                    <p className="font-bold text-white">{cat.name}</p>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteCategory(cat.id);
                    }}
                    aria-label={`Delete ${cat.name}`}
                    className="p-2 text-white hover:text-red-400 transition-colors"
                  >
                    <Trash size={18} />
                  </button>
                </div>
              );
            })}
          </div>

          {/* Add Category Form */}
          <div className="glass-card p-6 border-white/10 space-y-6">
            <p className="text-sm font-black text-white/80 uppercase">Add New Category</p>
            <div className="space-y-4">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Category Name"
                className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-white font-bold outline-none focus:border-neon-blue transition-all"
              />

              <div>
                <p className="text-[10px] font-black text-white/30 uppercase mb-3">Pick Color</p>
                <div className="grid grid-cols-7 gap-3 justify-items-center">
                  {colors.map(color => (
                    <button
                      key={color}
                      onClick={() => setNewCatColor(color)}
                      className={`w-8 h-8 rounded-full border-2 transition-all ${newCatColor === color ? 'border-white scale-110' : 'border-white/10'}`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[10px] font-black text-white/30 uppercase mb-3">Pick Icon</p>
                <div className="grid grid-cols-6 gap-3">
                  {icons.map(iconName => {
                    const IconComp = ICON_MAP[iconName];
                    return (
                      <button
                        key={iconName}
                        onClick={() => setNewCatIcon(iconName)}
                        className={`p-2 rounded-xl border transition-all flex items-center justify-center ${newCatIcon === iconName ? 'bg-white/10 border-white text-white' : 'bg-white/5 border-white/5 text-white/30'}`}
                      >
                        <IconComp size={18} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                onClick={handleAddCategory}
                disabled={isAdding || !newCatName}
                className="w-full py-4 bg-neon-blue text-black font-black rounded-xl active:scale-95 transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isAdding ? <div className="w-5 h-5 border-2 border-black/20 border-t-black rounded-full animate-spin"></div> : <><Plus size={20} strokeWidth={3} /> ADD CATEGORY</>}
              </button>
            </div>
          </div>
        </section>

        {/* Logout Section */}
        <section className="pt-4 pb-10">
          <button
            onClick={onLogout}
            className="w-full py-5 bg-red-500/10 border border-red-500/20 text-red-400 font-black rounded-2xl flex items-center justify-center gap-3 active:scale-95 transition-all"
          >
            <LogOut size={20} /> LOG OUT
          </button>
        </section>
      </main>
      
       {editState && (() => {
        const PreviewIcon = ICON_MAP[editState.icon] || MoreHorizontal;
        const hasChanges =
          editState.name.trim() !== editState.originalName ||
          editState.color !== editState.originalColor ||
          editState.icon !== editState.originalIcon;

        return (
          <div
            onClick={closeEditCategory}
            onTouchStart={(e) => e.stopPropagation()}
            onTouchMove={(e) => e.stopPropagation()}
            className="absolute inset-0 z-[150] flex items-center justify-center p-6 backdrop-blur-md bg-black/60 cursor-pointer"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full glass-card p-6 border-white/10 cursor-default max-h-[85%] overflow-y-auto"
            >
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center bg-white/5" style={{ color: editState.color }}>
                    <PreviewIcon size={22} />
                  </div>
                  <div>
                    <p className="text-sm font-black text-white">Edit Category</p>
                    <p className="text-xs font-bold uppercase tracking-widest" style={{ color: editState.color }}>
                      {editState.name.trim() || editState.originalName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeEditCategory}
                  aria-label="Close edit category"
                  className="p-2 rounded-xl bg-white/5 border border-white/10 text-white/60 active:scale-95"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="space-y-5">
                <div>
                  <p className="text-[10px] font-black text-white/30 uppercase mb-2">Category Name</p>
                  <input
                    type="text"
                    value={editState.name}
                    onChange={(e) =>
                      setEditState(prev => prev && { ...prev, name: e.target.value, error: "" })
                    }
                    placeholder="Category Name"
                    className="w-full bg-white/5 border border-white/10 rounded-xl p-4 text-white font-bold outline-none focus:border-neon-blue transition-all"
                  />
                </div>

                <div>
                  <p className="text-[10px] font-black text-white/30 uppercase mb-3">Pick Color</p>
                  <div className="grid grid-cols-7 gap-3 justify-items-center">
                    {colors.map(color => (
                      <button
                        key={color}
                        type="button"
                        onClick={() =>
                          setEditState(prev => prev && { ...prev, color, error: "" })
                        }
                        aria-label={`Select color ${color}`}
                        className={`w-8 h-8 rounded-full border-2 transition-all ${editState.color === color ? 'border-white scale-110' : 'border-white/10'}`}
                        style={{ backgroundColor: color }}
                      />
                    ))}
                  </div>
                </div>

                <div>
                  <p className="text-[10px] font-black text-white/30 uppercase mb-3">Pick Icon</p>
                  <div className="grid grid-cols-6 gap-3">
                    {icons.map(iconName => {
                      const IconComp = ICON_MAP[iconName];
                      return (
                        <button
                          key={iconName}
                          type="button"
                          onClick={() =>
                            setEditState(prev => prev && { ...prev, icon: iconName, error: "" })
                          }
                          aria-label={`Select icon ${iconName}`}
                          className={`p-2 rounded-xl border transition-all flex items-center justify-center ${editState.icon === iconName ? 'bg-white/10 border-white text-white' : 'bg-white/5 border-white/5 text-white/30'}`}
                        >
                          <IconComp size={18} />
                        </button>
                      );
                    })}
                  </div>
                </div>

                {editState.error && (
                  <p className="text-xs font-bold text-red-400">{editState.error}</p>
                )}

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={closeEditCategory}
                    disabled={editState.saving}
                    className="py-4 bg-white/5 border border-white/10 rounded-2xl text-white font-black text-sm active:scale-95 transition-all disabled:opacity-50"
                  >
                    CANCEL
                  </button>
                  <button
                    type="button"
                    onClick={handleUpdateCategory}
                    disabled={editState.saving || !editState.name.trim() || !hasChanges}
                    className="py-4 bg-neon-blue text-black rounded-2xl font-black text-sm active:scale-95 transition-all disabled:opacity-40 flex items-center justify-center gap-2"
                  >
                    {editState.saving ? (
                      <div className="w-5 h-5 border-2 border-black/20 border-t-black rounded-full animate-spin" />
                    ) : (
                      <><Save size={18} /> SAVE</>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}

function FailView({ onRetry, onBack }: any) {
  return (
    <div className="flex flex-col h-full z-10">
      <main className="flex-1 px-8 flex flex-col items-center justify-center text-center">
        <div className="w-24 h-24 rounded-full flex items-center justify-center mb-8 border border-red-500/30 bg-red-500/10"><AlertCircle size={48} className="text-red-400" /></div>
        <h1 className="text-3xl font-black mb-4 text-white">Invalid Receipt</h1>
        <p className="text-white/60 mb-8 leading-relaxed">The image you uploaded does not appear to be a valid receipt, bill, or invoice. Please try again with a clearer photo of a physical receipt.</p>

        <div className="w-full glass-card p-6 border-white/10 text-left space-y-3">
          <p className="text-[10px] font-black uppercase text-white/30 tracking-widest">Tips for better scans:</p>
          <ul className="text-sm text-white/80 space-y-2">
            <li className="flex gap-2"><span>•</span> Ensure good lighting</li>
            <li className="flex gap-2"><span>•</span> Lay receipt on a flat surface</li>
            <li className="flex gap-2"><span>•</span> Capture the entire document</li>
          </ul>
        </div>
      </main>
      <footer className="safe-bottom px-6 shrink-0 py-4 space-y-3">
        <button onClick={onRetry} className="w-full h-16 bg-white text-black rounded-[2rem] font-black text-lg flex items-center justify-center gap-3 active:scale-95 transition-all">TRY AGAIN</button>
        <button onClick={onBack} className="w-full h-16 bg-white/5 border border-white/10 text-white rounded-[2rem] font-black text-lg flex items-center justify-center gap-3 active:scale-95 transition-all">BACK TO ACTIVITY</button>
      </footer>
    </div>
  );
}
