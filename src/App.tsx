/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { 
  Users, 
  Calendar, 
  BarChart3, 
  Settings, 
  Plus, 
  ChevronRight, 
  Check,
  CheckCircle2, 
  Clock, 
  UserMinus, 
  Plane, 
  XCircle,
  Download,
  Search,
  Filter,
  LogOut,
  Menu,
  X,
  AlertCircle,
  FileSpreadsheet
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer, 
  PieChart, 
  Pie, 
  Cell,
  BarChart,
  Bar,
  Legend
} from 'recharts';
import * as XLSX from 'xlsx';
import { format, subMonths, startOfMonth, endOfMonth, isWithinInterval, parseISO } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// --- Types ---

type Role = 'SuperAdmin' | 'Admin' | 'SectionLeader';

interface User {
  id: number;
  username: string;
  role: Role;
  section?: string;
}

interface Member {
  id: number;
  name: string;
  section: string;
  phone: string;
  status: 'Active' | 'Inactive' | 'Retired';
  join_date: string;
  remarks?: string;
}

interface Activity {
  id: number;
  name: string;
  type: '排练' | '演出' | '会议' | '培训' | '其他';
  date: string;
  start_time: string;
  location: string;
  remarks: string;
  include_in_stats: number;
}

type AttendanceStatus = '出席' | '迟到' | '请假' | '请假离境' | '缺席';

interface AttendanceRecord {
  id?: number;
  activity_id: number;
  member_id: number;
  status: AttendanceStatus;
  remarks?: string;
}

// --- Constants ---

const SECTIONS = ['女高音', '女低音', '男高音', '男低音', '民乐队', '管乐队', '女小合', '男小合', '朗诵组', '模特组'];
const ACTIVITY_TYPES = ['排练', '演出', '会议', '培训', '其他'];
const ATTENDANCE_STATUSES: { label: string; value: AttendanceStatus; color: string; icon: any }[] = [
  { label: '出席', value: '出席', color: 'bg-emerald-500', icon: CheckCircle2 },
  { label: '迟到', value: '迟到', color: 'bg-amber-500', icon: Clock },
  { label: '请假', value: '请假', color: 'bg-blue-500', icon: UserMinus },
  { label: '离境', value: '请假离境', color: 'bg-indigo-500', icon: Plane },
  { label: '缺席', value: '缺席', color: 'bg-rose-500', icon: XCircle },
];

// --- Components ---

const Card = ({ children, className }: { children: React.ReactNode; className?: string; key?: React.Key }) => (
  <div className={cn("bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden", className)}>
    {children}
  </div>
);

const Button = ({ 
  children, 
  onClick, 
  variant = 'primary', 
  className,
  disabled,
  type = 'button'
}: { 
  children: React.ReactNode; 
  onClick?: () => void; 
  variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';
  className?: string;
  disabled?: boolean;
  type?: 'button' | 'submit';
  key?: React.Key;
}) => {
  const variants = {
    primary: 'bg-slate-900 text-white hover:bg-slate-800 shadow-sm',
    secondary: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm',
    outline: 'border border-slate-200 text-slate-700 hover:bg-slate-50',
    danger: 'bg-rose-500 text-white hover:bg-rose-600 shadow-sm',
    ghost: 'text-slate-600 hover:bg-slate-100',
  };

  return (
    <button
      type={type}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "px-4 py-2 rounded-xl font-medium transition-all active:scale-95 disabled:opacity-50 disabled:pointer-events-none flex items-center justify-center gap-2",
        variants[variant],
        className
      )}
    >
      {children}
    </button>
  );
};

const Input = ({ 
  label, 
  value, 
  onChange, 
  type = 'text', 
  placeholder,
  className,
  required
}: { 
  label?: string; 
  value: string; 
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void; 
  type?: string;
  placeholder?: string;
  className?: string;
  required?: boolean;
}) => (
  <div className={cn("space-y-1.5", className)}>
    {label && <label className="text-sm font-medium text-slate-700">{label}</label>}
    <input
      type={type}
      value={value}
      onChange={onChange}
      placeholder={placeholder}
      required={required}
      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all"
    />
  </div>
);

const Select = ({ 
  label, 
  value, 
  onChange, 
  options,
  className 
}: { 
  label?: string; 
  value: string; 
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void; 
  options: { label: string; value: string }[];
  className?: string;
}) => (
  <div className={cn("space-y-1.5", className)}>
    {label && <label className="text-sm font-medium text-slate-700">{label}</label>}
    <select
      value={value}
      onChange={onChange}
      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900 transition-all appearance-none"
    >
      {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
    </select>
  </div>
);

// --- Main App ---

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'members' | 'activities' | 'stats' | 'users'>('dashboard');
  const [members, setMembers] = useState<Member[]>([]);
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  
  const [isUserManualOpen, setIsUserManualOpen] = useState(false);
  
  // Login state
  const [selectedLoginRole, setSelectedLoginRole] = useState<{ role: Role; section?: string } | null>(null);
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [isChangePasswordModalOpen, setIsChangePasswordModalOpen] = useState(false);

  // Modals
  const [isMemberModalOpen, setIsMemberModalOpen] = useState(false);
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [isAttendanceModalOpen, setIsAttendanceModalOpen] = useState(false);
  const [selectedActivity, setSelectedActivity] = useState<Activity | null>(null);
  const [editingMember, setEditingMember] = useState<Member | null>(null);

  useEffect(() => {
    if (currentUser) {
      fetchData();
    }
  }, [currentUser]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const sectionQuery = currentUser?.role === 'SectionLeader' ? `?section=${currentUser.section}` : '';
      const [membersRes, activitiesRes] = await Promise.all([
        fetch(`/api/members${sectionQuery}`),
        fetch('/api/activities')
      ]);
      const membersData = await membersRes.json();
      const activitiesData = await activitiesRes.json();
      setMembers(membersData);
      setActivities(activitiesData);
    } catch (error) {
      console.error("Failed to fetch data", error);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedLoginRole) return;
    
    setLoginError('');
    const username = selectedLoginRole.role === 'SectionLeader' 
      ? `${selectedLoginRole.section}_leader` 
      : selectedLoginRole.role === 'SuperAdmin' ? 'conductor' : 'admin';

    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: loginPassword })
      });
      if (res.ok) {
        const user = await res.json();
        setCurrentUser(user);
        setSelectedLoginRole(null);
        setLoginPassword('');
      } else {
        const err = await res.json();
        setLoginError(err.error || '密码错误');
      }
    } catch (error) {
      setLoginError('网络错误，请稍后再试');
    }
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setActiveTab('dashboard');
    setSelectedLoginRole(null);
    setLoginPassword('');
  };

  const exportToExcel = (data: any[], fileName: string) => {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    XLSX.writeFile(wb, `${fileName}.xlsx`);
  };

  // --- Views ---

  if (!currentUser) {
    return (
      <div className="min-h-screen bg-sky-50 flex items-center justify-center p-6">
        <div className="max-w-2xl w-full space-y-8">
          <div className="text-center space-y-2">
            <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl bg-slate-900 text-white mb-4">
              <Users size={40} />
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-slate-900">长江合唱团考勤系统</h1>
            <p className="text-slate-500">v1.2.0 • 请选择身份并输入密码登录</p>
          </div>

          {!selectedLoginRole ? (
            <div className="grid gap-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Button onClick={() => setSelectedLoginRole({ role: 'SuperAdmin' })} variant="primary" className="h-16 text-lg">
                  团长登录
                </Button>
                <Button onClick={() => setSelectedLoginRole({ role: 'Admin' })} variant="outline" className="h-16 text-lg bg-white">
                  行政管理员登录
                </Button>
              </div>
              
              <div className="relative py-4">
                <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-slate-200"></span></div>
                <div className="relative flex justify-center text-xs uppercase"><span className="bg-sky-50 px-2 text-slate-500 font-bold">声部长 / 部门负责人入口</span></div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {SECTIONS.map(section => (
                  <Button 
                    key={section} 
                    onClick={() => setSelectedLoginRole({ role: 'SectionLeader', section })} 
                    variant="outline" 
                    className="h-14 bg-white text-sm"
                  >
                    {section}
                  </Button>
                ))}
              </div>
            </div>
          ) : (
            <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }}>
              <Card className="p-8 max-w-md mx-auto">
                <div className="flex items-center justify-between mb-6">
                  <h2 className="text-xl font-bold text-slate-900">
                    {selectedLoginRole.role === 'SuperAdmin' ? '团长' : selectedLoginRole.role === 'Admin' ? '管理员' : selectedLoginRole.section} 登录
                  </h2>
                  <button onClick={() => { setSelectedLoginRole(null); setLoginError(''); setLoginPassword(''); }} className="text-slate-400 hover:text-slate-600">
                    <X size={20} />
                  </button>
                </div>
                <form onSubmit={handleLogin} className="space-y-6">
                  <Input 
                    label="密码" 
                    type="password" 
                    value={loginPassword} 
                    onChange={e => setLoginPassword(e.target.value)} 
                    placeholder="请输入登录密码" 
                  />
                  {loginError && (
                    <div className="p-3 bg-rose-50 text-rose-600 text-sm rounded-xl flex items-center gap-2">
                      <AlertCircle size={16} />
                      {loginError}
                    </div>
                  )}
                  <Button type="submit" className="w-full h-12 text-lg">
                    确认登录
                  </Button>
                  <Button onClick={() => { setSelectedLoginRole(null); setLoginError(''); setLoginPassword(''); }} variant="ghost" className="w-full">
                    返回选择身份
                  </Button>
                </form>
              </Card>
            </motion.div>
          )}
          
          <p className="text-xs text-center text-slate-400">
            默认密码为 123。找回密码请联系团长或管理员。
          </p>

          <div className="flex justify-center pt-4">
            <button 
              onClick={() => setIsUserManualOpen(true)}
              className="flex items-center gap-2 text-sm font-bold text-blue-600 hover:text-blue-700 transition-colors bg-white px-6 py-3 rounded-2xl shadow-sm border border-blue-100"
            >
              <AlertCircle size={18} />
              <span>使用说明 (首次使用必看)</span>
            </button>
          </div>
        </div>
        {isUserManualOpen && <UserManualModal onClose={() => setIsUserManualOpen(false)} />}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-sky-50 flex flex-col md:flex-row">
      {/* Sidebar */}
      <aside className={cn(
        "fixed inset-y-0 left-0 z-50 w-64 bg-white border-r border-slate-200 transform transition-transform duration-300 ease-in-out md:relative md:translate-x-0",
        isSidebarOpen ? "translate-x-0" : "-translate-x-full"
      )}>
        <div className="h-full flex flex-col">
          <div className="p-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center text-white">
                <Users size={20} />
              </div>
              <div>
                <h2 className="font-bold text-slate-900 leading-tight">长江合唱团</h2>
                <p className="text-xs text-slate-500">考勤管理系统</p>
              </div>
            </div>
            <button onClick={() => setIsSidebarOpen(false)} className="md:hidden text-slate-400">
              <X size={24} />
            </button>
          </div>

          <nav className="flex-1 px-4 space-y-1">
            <NavItem active={activeTab === 'dashboard'} onClick={() => { setActiveTab('dashboard'); setIsSidebarOpen(false); }} icon={<BarChart3 size={20} />} label="仪表盘" />
            <NavItem active={activeTab === 'members'} onClick={() => { setActiveTab('members'); setIsSidebarOpen(false); }} icon={<Users size={20} />} label="成员管理" />
            <NavItem active={activeTab === 'activities'} onClick={() => { setActiveTab('activities'); setIsSidebarOpen(false); }} icon={<Calendar size={20} />} label="活动考勤" />
            <NavItem active={activeTab === 'stats'} onClick={() => { setActiveTab('stats'); setIsSidebarOpen(false); }} icon={<BarChart3 size={20} />} label="统计报表" />
            {(currentUser.role === 'SuperAdmin' || currentUser.role === 'Admin') && (
              <NavItem active={activeTab === 'users'} onClick={() => { setActiveTab('users'); setIsSidebarOpen(false); }} icon={<Settings size={20} />} label="账号管理" />
            )}
          </nav>

          <div className="p-4 border-t border-slate-100">
            <div className="bg-slate-50 rounded-2xl p-4 mb-4">
              <p className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-1">当前角色</p>
              <p className="font-bold text-slate-900">{currentUser.role === 'SuperAdmin' ? '团长' : currentUser.role === 'Admin' ? '管理员' : `${currentUser.section}声部长`}</p>
              <button 
                onClick={() => setIsChangePasswordModalOpen(true)}
                className="mt-2 text-[10px] text-blue-600 hover:underline font-bold uppercase tracking-wider"
              >
                修改我的密码
              </button>
            </div>
            <Button onClick={handleLogout} variant="ghost" className="w-full justify-start text-rose-500 hover:bg-rose-50 hover:text-rose-600">
              <LogOut size={20} />
              <span>退出登录</span>
            </Button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Header */}
        <header className="h-16 bg-white border-bottom border-slate-200 flex items-center justify-between px-6 sticky top-0 z-40">
          <div className="flex items-center gap-4">
            <button onClick={() => setIsSidebarOpen(true)} className="md:hidden text-slate-600">
              <Menu size={24} />
            </button>
            <h1 className="text-xl font-bold text-slate-900">
              {activeTab === 'dashboard' && '仪表盘'}
              {activeTab === 'members' && '成员管理'}
              {activeTab === 'activities' && '活动考勤'}
              {activeTab === 'stats' && '统计报表'}
              {activeTab === 'users' && '账号管理'}
            </h1>
          </div>
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 bg-slate-100 rounded-full text-sm font-medium text-slate-600">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              系统运行中
            </div>
          </div>
        </header>

        {/* Scrollable Area */}
        <div className="flex-1 overflow-y-auto p-6">
          <AnimatePresence mode="wait">
            {activeTab === 'dashboard' && <DashboardView key="dashboard" members={members} activities={activities} currentUser={currentUser} />}
            {activeTab === 'members' && <MembersView key="members" members={members} currentUser={currentUser} onRefresh={fetchData} />}
            {activeTab === 'activities' && <ActivitiesView key="activities" activities={activities} currentUser={currentUser} onRefresh={fetchData} onMarkAttendance={(act) => { setSelectedActivity(act); setIsAttendanceModalOpen(true); }} />}
            {activeTab === 'stats' && <StatsView key="stats" members={members} activities={activities} />}
            {activeTab === 'users' && <UsersView key="users" currentUser={currentUser} />}
          </AnimatePresence>
        </div>
      </main>

      {/* Modals */}
      {isAttendanceModalOpen && selectedActivity && (
        <AttendanceModal 
          activity={selectedActivity} 
          members={members} 
          onClose={() => setIsAttendanceModalOpen(false)} 
          onSuccess={fetchData}
          currentUser={currentUser}
        />
      )}

      {isMemberModalOpen && (
        <MemberModal 
          member={editingMember} 
          currentUser={currentUser}
          onClose={() => { setIsMemberModalOpen(false); setEditingMember(null); }} 
          onSuccess={() => { setIsMemberModalOpen(false); setEditingMember(null); fetchData(); }} 
        />
      )}

      {isActivityModalOpen && (
        <ActivityModal 
          onClose={() => setIsActivityModalOpen(false)} 
          onSuccess={fetchData} 
        />
      )}

      {isChangePasswordModalOpen && (
        <ChangePasswordModal 
          user={currentUser} 
          onClose={() => setIsChangePasswordModalOpen(false)} 
        />
      )}

      {/* Floating Action Button for mobile */}
      <div className="fixed bottom-6 right-6 md:hidden flex flex-col gap-3">
        {activeTab === 'members' && (
          <button onClick={() => setIsMemberModalOpen(true)} className="w-14 h-14 rounded-full bg-slate-900 text-white shadow-lg flex items-center justify-center">
            <Plus size={28} />
          </button>
        )}
        {activeTab === 'activities' && (
          <button onClick={() => setIsActivityModalOpen(true)} className="w-14 h-14 rounded-full bg-slate-900 text-white shadow-lg flex items-center justify-center">
            <Plus size={28} />
          </button>
        )}
      </div>
    </div>
  );
}

function ChangePasswordModal({ user, onClose }: { user: User; onClose: () => void }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    
    if (newPassword !== confirmPassword) {
      setError('两次输入的新密码不一致');
      return;
    }

    try {
      const res = await fetch('/api/users/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: user.id, oldPassword, newPassword })
      });
      
      if (res.ok) {
        setSuccess(true);
        setTimeout(onClose, 1500);
      } else {
        const data = await res.json();
        setError(data.error || '修改失败');
      }
    } catch (err) {
      setError('网络错误');
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between">
          <h3 className="text-xl font-bold text-slate-900">修改我的密码</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={24} /></button>
        </div>
        
        <div className="p-6">
          {success ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto">
                <Check size={32} />
              </div>
              <p className="text-lg font-bold text-slate-900">密码修改成功！</p>
              <p className="text-sm text-slate-500">正在关闭窗口...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input label="当前密码" type="password" value={oldPassword} onChange={e => setOldPassword(e.target.value)} required />
              <Input label="新密码" type="password" value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
              <Input label="确认新密码" type="password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
              
              {error && (
                <div className="p-3 bg-rose-50 text-rose-600 text-sm rounded-xl flex items-center gap-2">
                  <AlertCircle size={16} />
                  {error}
                </div>
              )}
              
              <div className="flex gap-3 pt-4">
                <Button type="button" variant="outline" onClick={onClose} className="flex-1">取消</Button>
                <Button type="submit" className="flex-1">确认修改</Button>
              </div>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}

// --- Sub-Views ---

function NavItem({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "w-full flex items-center gap-3 px-4 py-3 rounded-xl font-medium transition-all",
        active 
          ? "bg-slate-900 text-white shadow-md shadow-slate-900/10" 
          : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"
      )}
    >
      {icon}
      <span>{label}</span>
      {active && <motion.div layoutId="activeNav" className="ml-auto w-1.5 h-1.5 rounded-full bg-white" />}
    </button>
  );
}

function DashboardView({ members, activities, currentUser }: { members: Member[]; activities: Activity[]; currentUser: User; key?: React.Key }) {
  const stats = useMemo(() => {
    const activeMembers = members.filter(m => m.status === 'Active');
    const recentActivities = activities.slice(0, 5);
    return {
      totalMembers: members.length,
      activeMembers: activeMembers.length,
      totalActivities: activities.length,
      recentActivities
    };
  }, [members, activities]);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }} className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard label="总团员数" value={stats.totalMembers} icon={<Users className="text-blue-500" />} trend="+2 本月" />
        <StatCard label="活跃团员" value={stats.activeMembers} icon={<CheckCircle2 className="text-emerald-500" />} trend="92%" />
        <StatCard label="累计活动" value={stats.totalActivities} icon={<Calendar className="text-amber-500" />} trend="本季度" />
        <StatCard label="平均出勤率" value="88.5%" icon={<BarChart3 className="text-indigo-500" />} trend="+1.2%" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2 p-6">
          <div className="flex items-center justify-between mb-6">
            <h3 className="text-lg font-bold text-slate-900">近期活动</h3>
            <Button variant="ghost" className="text-sm">查看全部</Button>
          </div>
          <div className="space-y-4">
            {stats.recentActivities.map(activity => (
              <div key={activity.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-2xl border border-slate-100">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-xl bg-white border border-slate-200 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-bold text-slate-400 uppercase">{format(parseISO(activity.date), 'MMM')}</span>
                    <span className="text-lg font-bold text-slate-900 leading-none">{format(parseISO(activity.date), 'dd')}</span>
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-900">{activity.name}</h4>
                    <p className="text-sm text-slate-500">{activity.type} • {activity.location || '排练厅'}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 bg-emerald-100 text-emerald-700 text-xs font-bold rounded-full">已完成</span>
                  <ChevronRight size={16} className="text-slate-300" />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-lg font-bold text-slate-900 mb-6">声部构成</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={SECTIONS.map(s => ({ name: s, value: members.filter(m => m.section === s).length }))}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  paddingAngle={5}
                  dataKey="value"
                >
                  {SECTIONS.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={['#3b82f6', '#10b981', '#f59e0b', '#6366f1'][index % 4]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
    </motion.div>
  );
}

function StatCard({ label, value, icon, trend }: { label: string; value: string | number; icon: React.ReactNode; trend: string }) {
  return (
    <Card className="p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="w-10 h-10 rounded-xl bg-slate-50 flex items-center justify-center">
          {icon}
        </div>
        <span className="text-xs font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg">{trend}</span>
      </div>
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="text-2xl font-bold text-slate-900">{value}</p>
    </Card>
  );
}

function MembersView({ members, currentUser, onRefresh }: { members: Member[]; currentUser: User; onRefresh: () => void; key?: React.Key }) {
  const [searchTerm, setSearchTerm] = useState('');
  const [sectionFilter, setSectionFilter] = useState(currentUser.role === 'SectionLeader' ? currentUser.section! : 'All');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);

  const filteredMembers = useMemo(() => {
    return members.filter(m => {
      const matchesSearch = m.name.toLowerCase().includes(searchTerm.toLowerCase()) || m.phone?.includes(searchTerm);
      const matchesSection = sectionFilter === 'All' || m.section === sectionFilter;
      return matchesSearch && matchesSection;
    });
  }, [members, searchTerm, sectionFilter]);

  const handleAdd = () => {
    setEditingMember(null);
    setIsModalOpen(true);
  };

  const handleEdit = (member: Member) => {
    setEditingMember(member);
    setIsModalOpen(true);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
        <div className="flex flex-1 gap-3 w-full">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={18} />
            <input
              type="text"
              placeholder="搜索团员姓名或手机号..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/5 focus:border-slate-900"
            />
          </div>
          {currentUser.role !== 'SectionLeader' && (
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="px-4 py-2.5 bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-slate-900/5"
            >
              <option value="All">所有声部</option>
              {SECTIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
        </div>
        <Button onClick={handleAdd} className="w-full sm:w-auto">
          <Plus size={20} />
          <span>新增成员</span>
        </Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">姓名</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">声部</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">联系方式</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">备注</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">状态</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {filteredMembers.map(member => (
                <tr key={member.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-600 font-bold text-xs">
                        {member.name.charAt(0)}
                      </div>
                      <span className="font-bold text-slate-900">{member.name}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-slate-600">{member.section}</td>
                  <td className="px-6 py-4 text-slate-600 font-mono text-sm">{member.phone || '-'}</td>
                  <td className="px-6 py-4 text-slate-500 text-sm truncate max-w-[150px]">{member.remarks || '-'}</td>
                  <td className="px-6 py-4">
                    <span className={cn(
                      "px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                      member.status === 'Active' ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
                    )}>
                      {member.status === 'Active' ? '活跃' : '休团'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-right">
                    <Button onClick={() => handleEdit(member)} variant="ghost" className="h-8 px-2 text-slate-400 hover:text-slate-900">
                      编辑
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {isModalOpen && (
        <MemberModal 
          member={editingMember} 
          currentUser={currentUser}
          onClose={() => setIsModalOpen(false)} 
          onSuccess={() => { setIsModalOpen(false); onRefresh(); }} 
        />
      )}
    </motion.div>
  );
}

function ActivitiesView({ activities, currentUser, onRefresh, onMarkAttendance }: { activities: Activity[]; currentUser: User; onRefresh: () => void; onMarkAttendance: (act: Activity) => void; key?: React.Key }) {
  const [isModalOpen, setIsModalOpen] = useState(false);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">活动列表</h2>
        <Button onClick={() => setIsModalOpen(true)}>
          <Plus size={20} />
          <span>创建活动</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {activities.map(activity => (
          <Card key={activity.id} className="p-5 hover:border-slate-300 transition-all group">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
                  <Calendar size={20} />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 group-hover:text-emerald-600 transition-colors">{activity.name}</h4>
                  <p className="text-xs text-slate-500">{activity.type}</p>
                </div>
              </div>
              <span className="text-xs font-mono text-slate-400">{activity.date}</span>
            </div>
            
            <div className="space-y-2 mb-6">
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Clock size={14} />
                <span>{activity.start_time || '未设置时间'}</span>
              </div>
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Users size={14} />
                <span>{activity.location || '排练厅'}</span>
              </div>
            </div>

            <Button onClick={() => onMarkAttendance(activity)} variant="outline" className="w-full">
              开始点名
              <ChevronRight size={16} />
            </Button>
          </Card>
        ))}
      </div>

      {isModalOpen && (
        <ActivityModal 
          onClose={() => setIsModalOpen(false)} 
          onSuccess={() => { setIsModalOpen(false); onRefresh(); }} 
        />
      )}
    </motion.div>
  );
}

function StatsView({ members, activities }: { members: Member[]; activities: Activity[]; key?: React.Key }) {
  const [attendanceData, setAttendanceData] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/stats/overview')
      .then(res => res.json())
      .then(data => {
        setAttendanceData(data);
        setLoading(false);
      });
  }, []);

  const handleExport = () => {
    const exportData = attendanceData.map(d => ({
      '声部': d.section,
      '成员数': d.member_count,
      '累计出席': d.total_present,
      '累计迟到': d.total_late,
      '累计缺席': d.total_absent,
      '出勤率': d.total_records > 0 ? `${((d.total_present / d.total_records) * 100).toFixed(1)}%` : '0%'
    }));
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "声部统计");
    XLSX.writeFile(wb, `长江合唱团考勤统计_${format(new Date(), 'yyyyMMdd')}.xlsx`);
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">统计分析</h2>
        <Button onClick={handleExport} variant="outline">
          <FileSpreadsheet size={20} />
          <span>导出 Excel</span>
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h3 className="text-md font-bold text-slate-900 mb-6">各声部出勤率对比</h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={attendanceData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="section" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Bar dataKey="total_present" name="出席" fill="#10b981" radius={[4, 4, 0, 0]} />
                <Bar dataKey="total_late" name="迟到" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="total_absent" name="缺席" fill="#f43f5e" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-md font-bold text-slate-900 mb-6">出勤趋势 (近6个月)</h3>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={[
                { month: '10月', rate: 85 },
                { month: '11月', rate: 88 },
                { month: '12月', rate: 82 },
                { month: '1月', rate: 90 },
                { month: '2月', rate: 92 },
                { month: '3月', rate: 88 },
              ]}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip 
                  contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                />
                <Line type="monotone" dataKey="rate" name="出勤率%" stroke="#6366f1" strokeWidth={3} dot={{ r: 4, fill: '#6366f1' }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card className="p-6">
        <h3 className="text-md font-bold text-slate-900 mb-4">声部数据概览</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100">
                <th className="py-3 text-xs font-bold text-slate-500 uppercase">声部</th>
                <th className="py-3 text-xs font-bold text-slate-500 uppercase">成员数</th>
                <th className="py-3 text-xs font-bold text-slate-500 uppercase">出席</th>
                <th className="py-3 text-xs font-bold text-slate-500 uppercase">迟到</th>
                <th className="py-3 text-xs font-bold text-slate-500 uppercase">缺席</th>
                <th className="py-3 text-xs font-bold text-slate-500 uppercase">出勤率</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {attendanceData.map(d => (
                <tr key={d.section}>
                  <td className="py-4 font-bold text-slate-900">{d.section}</td>
                  <td className="py-4 text-slate-600">{d.member_count}</td>
                  <td className="py-4 text-emerald-600 font-medium">{d.total_present}</td>
                  <td className="py-4 text-amber-600 font-medium">{d.total_late}</td>
                  <td className="py-4 text-rose-600 font-medium">{d.total_absent}</td>
                  <td className="py-4">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div 
                          className="h-full bg-slate-900 rounded-full" 
                          style={{ width: `${d.total_records > 0 ? (d.total_present / d.total_records) * 100 : 0}%` }} 
                        />
                      </div>
                      <span className="text-xs font-bold text-slate-900">
                        {d.total_records > 0 ? `${((d.total_present / d.total_records) * 100).toFixed(0)}%` : '0%'}
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}

function UsersView({ currentUser }: { currentUser: User; key?: React.Key }) {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [resettingUser, setResettingUser] = useState<any | null>(null);
  const [newPassword, setNewPassword] = useState('');
  const [isResetModalOpen, setIsResetModalOpen] = useState(false);

  const fetchUsers = () => {
    fetch('/api/users')
      .then(res => res.json())
      .then(data => {
        setUsers(data);
        setLoading(false);
      });
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resettingUser || !newPassword) return;

    try {
      await fetch('/api/users/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: resettingUser.id, newPassword })
      });
      setIsResetModalOpen(false);
      setResettingUser(null);
      setNewPassword('');
      alert("密码重置成功");
    } catch (error) {
      alert("重置失败");
    }
  };

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-6">
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-100">
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">账号</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">角色</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider">所属声部/部门</th>
                <th className="px-6 py-4 text-xs font-bold text-slate-500 uppercase tracking-wider text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-50">
              {users.map(user => (
                <tr key={user.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-6 py-4 font-bold text-slate-900">{user.username}</td>
                  <td className="px-6 py-4 text-slate-600">{user.role}</td>
                  <td className="px-6 py-4 text-slate-600">{user.section || '-'}</td>
                  <td className="px-6 py-4 text-right">
                    <Button onClick={() => { setResettingUser(user); setIsResetModalOpen(true); }} variant="outline" className="h-8 text-xs">
                      重置密码
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {isResetModalOpen && resettingUser && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-xl font-bold text-slate-900">重置密码: {resettingUser.username}</h3>
              <button onClick={() => setIsResetModalOpen(false)} className="text-slate-400 hover:text-slate-600"><X size={24} /></button>
            </div>
            <div className="p-6">
              <form onSubmit={handleResetPassword} className="space-y-4">
                <Input 
                  label="新密码" 
                  type="password" 
                  value={newPassword} 
                  onChange={e => setNewPassword(e.target.value)} 
                  placeholder="请输入新密码" 
                  required 
                />
                <div className="flex gap-3 pt-4">
                  <Button type="button" variant="outline" onClick={() => setIsResetModalOpen(false)} className="flex-1">取消</Button>
                  <Button type="submit" className="flex-1">确认重置</Button>
                </div>
              </form>
            </div>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
}

// --- Modals ---

function AttendanceModal({ activity, members, onClose, onSuccess, currentUser }: { activity: Activity; members: Member[]; onClose: () => void; onSuccess: () => void; currentUser: User }) {
  const [records, setRecords] = useState<Record<number, AttendanceStatus>>({});
  const [remarks, setRemarks] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/attendance/${activity.id}`)
      .then(res => res.json())
      .then(data => {
        const initialRecords: Record<number, AttendanceStatus> = {};
        const initialRemarks: Record<number, string> = {};
        data.forEach((r: any) => {
          initialRecords[r.member_id] = r.status as AttendanceStatus;
          initialRemarks[r.member_id] = r.remarks || '';
        });
        setRecords(initialRecords);
        setRemarks(initialRemarks);
      });
  }, [activity.id]);

  const filteredMembers = useMemo(() => {
    if (currentUser.role === 'SectionLeader') {
      return members.filter(m => m.section === currentUser.section && m.status === 'Active');
    }
    return members.filter(m => m.status === 'Active');
  }, [members, currentUser]);

  const handleStatusChange = (memberId: number, status: AttendanceStatus) => {
    setRecords(prev => ({ ...prev, [memberId]: status }));
  };

  const handleRemarkChange = (memberId: number, remark: string) => {
    setRemarks(prev => ({ ...prev, [memberId]: remark }));
  };

  const handleSave = async () => {
    setSaving(true);
    const payload = Object.entries(records).map(([memberId, status]) => ({
      activity_id: activity.id,
      member_id: parseInt(memberId),
      status,
      remarks: remarks[parseInt(memberId)] || ''
    }));

    try {
      await fetch('/api/attendance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      onSuccess();
      onClose();
    } catch (error) {
      console.error("Failed to save attendance", error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }} 
        animate={{ opacity: 1, scale: 1, y: 0 }} 
        className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-xl font-bold text-slate-900">{activity.name} - 点名</h3>
            <p className="text-sm text-slate-500">{activity.date} • {activity.type}</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white rounded-full transition-colors">
            <X size={24} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {filteredMembers.map(member => (
            <div key={member.id} className="p-4 bg-slate-50 rounded-2xl border border-slate-100 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-900 font-bold">
                    {member.name.charAt(0)}
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">{member.name}</p>
                    <p className="text-xs text-slate-500">{member.section}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {ATTENDANCE_STATUSES.map(status => (
                    <button
                      key={status.value}
                      onClick={() => handleStatusChange(member.id, status.value)}
                      className={cn(
                        "flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all",
                        records[member.id] === status.value
                          ? `${status.color} text-white shadow-md`
                          : "bg-white text-slate-500 border border-slate-200 hover:border-slate-300"
                      )}
                    >
                      <status.icon size={14} />
                      {status.label}
                    </button>
                  ))}
                </div>
              </div>
              
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500 whitespace-nowrap">备注:</span>
                <input 
                  type="text" 
                  value={remarks[member.id] || ''} 
                  onChange={(e) => handleRemarkChange(member.id, e.target.value)}
                  placeholder="输入考勤备注..."
                  className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-sm focus:outline-none focus:ring-1 focus:ring-slate-900/10"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="p-6 border-t border-slate-100 flex items-center justify-end gap-3">
          <Button variant="outline" onClick={onClose}>取消</Button>
          <Button onClick={handleSave} disabled={saving} className="min-w-[120px]">
            {saving ? '保存中...' : '保存考勤'}
          </Button>
        </div>
      </motion.div>
    </div>
  );
}

function MemberModal({ member, currentUser, onClose, onSuccess }: { member: Member | null; currentUser: User; onClose: () => void; onSuccess: () => void }) {
  const [name, setName] = useState(member?.name || '');
  const [section, setSection] = useState(member?.section || (currentUser.role === 'SectionLeader' ? currentUser.section! : SECTIONS[0]));
  const [phone, setPhone] = useState(member?.phone || '');
  const [status, setStatus] = useState(member?.status || 'Active');
  const [remarks, setRemarks] = useState(member?.remarks || '');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const method = member ? 'PUT' : 'POST';
    const url = member ? `/api/members/${member.id}` : '/api/members';

    try {
      await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, section, phone, status, remarks })
      });
      onSuccess();
    } catch (error) {
      console.error("Failed to save member", error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl p-8">
        <h3 className="text-2xl font-bold text-slate-900 mb-6">{member ? '编辑成员' : '新增成员'}</h3>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="姓名" value={name} onChange={e => setName(e.target.value)} placeholder="输入团员姓名" required />
          {currentUser.role !== 'SectionLeader' ? (
            <Select label="声部" value={section} onChange={e => setSection(e.target.value)} options={SECTIONS.map(s => ({ label: s, value: s }))} />
          ) : (
            <div className="space-y-1">
              <label className="text-sm font-medium text-slate-700">声部</label>
              <div className="px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-500 font-bold">
                {currentUser.section}
              </div>
            </div>
          )}
          <Input label="手机号" value={phone} onChange={e => setPhone(e.target.value)} placeholder="输入手机号" />
          <Input label="备注" value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="输入成员备注信息" />
          {member && (
            <Select label="状态" value={status} onChange={e => setStatus(e.target.value as any)} options={[
              { label: '活跃', value: 'Active' },
              { label: '休团', value: 'Inactive' },
              { label: '退团', value: 'Retired' }
            ]} />
          )}
          <div className="pt-4 flex gap-3">
            <Button variant="outline" onClick={onClose} className="flex-1">取消</Button>
            <Button type="submit" disabled={saving} className="flex-1">
              {saving ? '保存中...' : '保存'}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}

function UserManualModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[80vh]">
        <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
          <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <AlertCircle className="text-blue-500" />
            使用说明
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600"><X size={24} /></button>
        </div>
        <div className="p-8 overflow-y-auto space-y-6 text-slate-600 leading-relaxed">
          <section>
            <h4 className="font-bold text-slate-900 mb-2">1. 登录系统</h4>
            <p>在首页选择您的身份（团长、行政管理员或各声部负责人），输入密码即可登录。初始密码统一为 <code className="bg-slate-100 px-1.5 py-0.5 rounded font-mono text-slate-900">123</code>。</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-900 mb-2">2. 成员管理</h4>
            <p>您可以查看团员名单、新增成员或编辑现有成员信息。声部长仅能管理所属声部的成员，且无法修改“声部”选项（系统已自动锁定）。</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-900 mb-2">3. 活动考勤</h4>
            <p>在“活动考勤”页面创建排练、演出或会议活动。点击活动卡片即可进入点名界面。考勤状态包括：出席、迟到、请假、离境、缺席。支持为每位成员添加考勤备注。</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-900 mb-2">4. 统计报表</h4>
            <p>系统自动生成出勤率统计。您可以按声部或按月份查看统计结果，并支持点击“导出 Excel”按钮下载详细报表。</p>
          </section>
          <section>
            <h4 className="font-bold text-slate-900 mb-2">5. 账号安全</h4>
            <p>为了您的账号安全，建议首次登录后点击侧边栏下方的“修改我的密码”进行密码更新。</p>
          </section>
        </div>
        <div className="p-6 border-t border-slate-100 bg-slate-50 flex justify-end">
          <Button onClick={onClose}>我知道了</Button>
        </div>
      </motion.div>
    </div>
  );
}

function ActivityModal({ onClose, onSuccess }: { onClose: () => void; onSuccess: () => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState('排练');
  const [date, setDate] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [startTime, setStartTime] = useState('19:00');
  const [location, setLocation] = useState('');
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await fetch('/api/activities', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, type, date, start_time: startTime, location, remarks })
      });
      onSuccess();
    } catch (error) {
      console.error("Failed to create activity", error);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="relative w-full max-w-md bg-white rounded-3xl shadow-2xl p-8">
        <h3 className="text-2xl font-bold text-slate-900 mb-6">创建活动</h3>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input label="活动名称" value={name} onChange={e => setName(e.target.value)} placeholder="如：周三常规排练" />
          <Select label="活动类型" value={type} onChange={e => setType(e.target.value)} options={ACTIVITY_TYPES.map(t => ({ label: t, value: t }))} />
          <div className="grid grid-cols-2 gap-4">
            <Input label="日期" type="date" value={date} onChange={e => setDate(e.target.value)} />
            <Input label="开始时间" type="time" value={startTime} onChange={e => setStartTime(e.target.value)} />
          </div>
          <Input label="地点" value={location} onChange={e => setLocation(e.target.value)} placeholder="排练厅" />
          <div className="pt-4 flex gap-3">
            <Button variant="outline" onClick={onClose} className="flex-1">取消</Button>
            <Button type="submit" disabled={saving} className="flex-1">
              {saving ? '创建' : '创建活动'}
            </Button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
