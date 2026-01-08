import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Slider } from '@/components/ui/slider'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import {
  Home as HomeIcon,
  Clock,
  Settings,
  MessageCircle,
  X,
  Plus,
  Minus,
  Send,
  Droplet,
  TrendingUp,
  Award,
  Calendar,
  Target,
  Flame,
  Sun,
  Moon,
  User,
  Loader2,
  ChevronRight,
  BarChart3,
  ChevronLeft,
  ChevronDown
} from 'lucide-react'
import { callAIAgent } from '@/utils/aiAgent'

// =============================================================================
// Types & Interfaces
// =============================================================================

interface UserProfile {
  name: string
  weight: number
  activityLevel: 'sedentary' | 'moderate' | 'active'
}

interface IntakeLog {
  timestamp: number
  amount: number
}

interface ChatMessage {
  role: 'user' | 'agent'
  content: string
  timestamp: number
}

interface Settings {
  remindersEnabled: boolean
  frequency: number
  quietHoursStart: string
  quietHoursEnd: string
  theme: 'light' | 'dark'
}

interface AppState {
  user_profile: UserProfile
  daily_goal: number
  intake_log: IntakeLog[]
  streak: number
  achievements: string[]
  settings: Settings
  last_logged_date: string
  chat_messages: ChatMessage[]
}

// =============================================================================
// Constants
// =============================================================================

const AGENT_ID = '695f9c8d5e0239738a835e35'

const SAMPLE_DATA: AppState = {
  user_profile: { name: 'Sarah', weight: 70, activityLevel: 'moderate' },
  daily_goal: 2500,
  intake_log: [
    { timestamp: new Date().setHours(8, 30, 0, 0), amount: 250 },
    { timestamp: new Date().setHours(10, 15, 0, 0), amount: 500 },
    { timestamp: new Date().setHours(13, 45, 0, 0), amount: 250 }
  ],
  streak: 5,
  achievements: ['first_liter', '7_day_streak'],
  settings: {
    remindersEnabled: true,
    frequency: 60,
    quietHoursStart: '22:00',
    quietHoursEnd: '08:00',
    theme: 'light'
  },
  last_logged_date: new Date().toISOString().split('T')[0],
  chat_messages: []
}

// Achievement definitions
const ACHIEVEMENTS = {
  first_liter: { name: 'First Liter', description: 'Logged your first liter', icon: Droplet },
  '7_day_streak': { name: '7-Day Streak', description: 'Hydrated for 7 days straight', icon: Flame },
  monthly_goal: { name: 'Monthly Goal', description: 'Hit your goal every day this month', icon: Target },
  '3_liter_day': { name: '3L Champion', description: 'Drank 3 liters in one day', icon: Award }
}

// =============================================================================
// Helper Functions
// =============================================================================

function calculateDailyGoal(weight: number, activityLevel: string): number {
  const baseAmount = weight * 35 // ml per kg
  const activityMultiplier = {
    sedentary: 1.0,
    moderate: 1.2,
    active: 1.4
  }[activityLevel] || 1.0
  return Math.round(baseAmount * activityMultiplier)
}

function getGreeting(): string {
  const hour = new Date().getHours()
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true
  })
}

function getTodayIntake(logs: IntakeLog[]): number {
  const today = new Date().toDateString()
  return logs
    .filter(log => new Date(log.timestamp).toDateString() === today)
    .reduce((sum, log) => sum + log.amount, 0)
}

function getTodayLogs(logs: IntakeLog[]): IntakeLog[] {
  const today = new Date().toDateString()
  return logs.filter(log => new Date(log.timestamp).toDateString() === today)
}

function getWeeklyAverage(logs: IntakeLog[]): number {
  const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000
  const weekLogs = logs.filter(log => log.timestamp >= weekAgo)
  if (weekLogs.length === 0) return 0

  const dailyTotals = new Map<string, number>()
  weekLogs.forEach(log => {
    const day = new Date(log.timestamp).toDateString()
    dailyTotals.set(day, (dailyTotals.get(day) || 0) + log.amount)
  })

  const total = Array.from(dailyTotals.values()).reduce((sum, val) => sum + val, 0)
  return Math.round(total / dailyTotals.size / 1000 * 10) / 10
}

function getHistoryData(logs: IntakeLog[], days: number) {
  const data = []
  const today = new Date()

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(today)
    date.setDate(date.getDate() - i)
    const dateStr = date.toDateString()

    const dayLogs = logs.filter(log => new Date(log.timestamp).toDateString() === dateStr)
    const total = dayLogs.reduce((sum, log) => sum + log.amount, 0)

    data.push({
      date: dateStr,
      label: i === 0 ? 'Today' : date.toLocaleDateString('en-US', { weekday: 'short' }),
      intake: total
    })
  }

  return data
}

// =============================================================================
// Main Component
// =============================================================================

export default function Home() {
  // Navigation state
  const [currentPage, setCurrentPage] = useState<'dashboard' | 'history' | 'settings'>('dashboard')
  const [chatOpen, setChatOpen] = useState(false)

  // App state
  const [appState, setAppState] = useState<AppState>(() => {
    const stored = localStorage.getItem('hydraremind_state')
    return stored ? JSON.parse(stored) : SAMPLE_DATA
  })

  // UI state
  const [customAmount, setCustomAmount] = useState('')
  const [customModalOpen, setCustomModalOpen] = useState(false)
  const [chatInput, setChatInput] = useState('')
  const [chatLoading, setChatLoading] = useState(false)
  const [confetti, setConfetti] = useState(false)
  const [historyTab, setHistoryTab] = useState<'week' | 'month' | 'all'>('week')
  const chatEndRef = useRef<HTMLDivElement>(null)

  // Persist state to localStorage
  useEffect(() => {
    localStorage.setItem('hydraremind_state', JSON.stringify(appState))
  }, [appState])

  // Auto-scroll chat
  useEffect(() => {
    if (chatOpen && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: 'smooth' })
    }
  }, [appState.chat_messages, chatOpen])

  // Calculate derived values
  const todayIntake = getTodayIntake(appState.intake_log)
  const todayLogs = getTodayLogs(appState.intake_log)
  const progressPercentage = Math.min(Math.round((todayIntake / appState.daily_goal) * 100), 100)
  const weeklyAverage = getWeeklyAverage(appState.intake_log)
  const glassesCount = Math.floor(todayIntake / 250)

  // Log water intake
  const logIntake = (amount: number) => {
    const newLog: IntakeLog = {
      timestamp: Date.now(),
      amount
    }

    setAppState(prev => {
      const newIntake = getTodayIntake([...prev.intake_log, newLog])
      const previousIntake = todayIntake

      // Check for milestones
      if (previousIntake < prev.daily_goal * 0.5 && newIntake >= prev.daily_goal * 0.5) {
        triggerConfetti()
      }
      if (previousIntake < prev.daily_goal && newIntake >= prev.daily_goal) {
        triggerConfetti()
      }

      return {
        ...prev,
        intake_log: [...prev.intake_log, newLog]
      }
    })
  }

  const triggerConfetti = () => {
    setConfetti(true)
    setTimeout(() => setConfetti(false), 3000)
  }

  const handleQuickLog = (amount: number) => {
    logIntake(amount)
  }

  const handleCustomLog = () => {
    const amount = parseInt(customAmount)
    if (amount > 0) {
      logIntake(amount)
      setCustomAmount('')
      setCustomModalOpen(false)
    }
  }

  // Chat functionality
  const sendChatMessage = async (message: string) => {
    if (!message.trim()) return

    // Add user message
    const userMessage: ChatMessage = {
      role: 'user',
      content: message,
      timestamp: Date.now()
    }

    setAppState(prev => ({
      ...prev,
      chat_messages: [...prev.chat_messages, userMessage]
    }))

    setChatInput('')
    setChatLoading(true)

    // Call agent
    const result = await callAIAgent(message, AGENT_ID, {
      user_id: `user-${appState.user_profile.name}`,
      session_id: `hydra-${Date.now()}`
    })

    setChatLoading(false)

    // Add agent response
    const agentMessage: ChatMessage = {
      role: 'agent',
      content: result.success
        ? (result.response.message || result.response.result?.text || JSON.stringify(result.response.result))
        : (result.error || 'Sorry, I could not process your request.'),
      timestamp: Date.now()
    }

    setAppState(prev => ({
      ...prev,
      chat_messages: [...prev.chat_messages, agentMessage]
    }))
  }

  const handleQuickReply = (message: string) => {
    if (message.startsWith('Log ')) {
      const amount = parseInt(message.replace('Log ', '').replace('ml', ''))
      logIntake(amount)
      const confirmMsg: ChatMessage = {
        role: 'agent',
        content: `Great! I've logged ${amount}ml of water for you. Keep up the good hydration!`,
        timestamp: Date.now()
      }
      setAppState(prev => ({
        ...prev,
        chat_messages: [...prev.chat_messages, confirmMsg]
      }))
    } else {
      sendChatMessage(message)
    }
  }

  // Settings handlers
  const updateProfile = (updates: Partial<UserProfile>) => {
    setAppState(prev => {
      const newProfile = { ...prev.user_profile, ...updates }
      const newGoal = calculateDailyGoal(newProfile.weight, newProfile.activityLevel)
      return {
        ...prev,
        user_profile: newProfile,
        daily_goal: newGoal
      }
    })
  }

  const updateSettings = (updates: Partial<Settings>) => {
    setAppState(prev => ({
      ...prev,
      settings: { ...prev.settings, ...updates }
    }))
  }

  // =============================================================================
  // Sub-Components
  // =============================================================================

  // Progress Ring Component
  function ProgressRing() {
    const radius = 100
    const circumference = 2 * Math.PI * radius
    const offset = circumference - (progressPercentage / 100) * circumference

    return (
      <div className="relative w-64 h-64 mx-auto">
        <svg className="transform -rotate-90 w-full h-full">
          <defs>
            <linearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#0077B6" />
              <stop offset="100%" stopColor="#00B4D8" />
            </linearGradient>
          </defs>

          {/* Background circle */}
          <circle
            cx="128"
            cy="128"
            r={radius}
            stroke="#E0F4F8"
            strokeWidth="20"
            fill="none"
          />

          {/* Progress circle */}
          <circle
            cx="128"
            cy="128"
            r={radius}
            stroke="url(#progressGradient)"
            strokeWidth="20"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className="transition-all duration-500 ease-out"
          />
        </svg>

        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <div className="text-4xl font-bold text-[#0077B6]">
            {(todayIntake / 1000).toFixed(1)}L
          </div>
          <div className="text-sm text-gray-500">
            / {(appState.daily_goal / 1000).toFixed(1)}L
          </div>
          <div className="text-2xl font-semibold text-[#00B4D8] mt-2">
            {progressPercentage}%
          </div>
        </div>
      </div>
    )
  }

  // Dashboard Page Component
  function DashboardPage() {
    return (
      <div className="pb-20 px-4 pt-4">
        {/* Greeting Card */}
        <Card className="mb-6 bg-gradient-to-br from-[#0077B6] to-[#00B4D8] text-white border-none">
          <CardHeader>
            <CardTitle className="text-2xl text-white">
              {getGreeting()}, {appState.user_profile.name}!
            </CardTitle>
            <CardDescription className="text-white/90">
              Stay hydrated and feel your best
            </CardDescription>
          </CardHeader>
        </Card>

        {/* Progress Ring */}
        <Card className="mb-6 bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardContent className="py-8">
            <ProgressRing />
          </CardContent>
        </Card>

        {/* Stats Row */}
        <div className="grid grid-cols-3 gap-3 mb-6">
          <Card className="bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
            <CardContent className="pt-6 pb-4 text-center">
              <Droplet className="h-6 w-6 mx-auto mb-2 text-[#0077B6]" />
              <div className="text-2xl font-bold text-[#0077B6]">{glassesCount}</div>
              <div className="text-xs text-gray-600">Glasses</div>
            </CardContent>
          </Card>

          <Card className="bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
            <CardContent className="pt-6 pb-4 text-center">
              <Flame className="h-6 w-6 mx-auto mb-2 text-[#FF6B6B]" />
              <div className="text-2xl font-bold text-[#FF6B6B]">{appState.streak}</div>
              <div className="text-xs text-gray-600">Day Streak</div>
            </CardContent>
          </Card>

          <Card className="bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
            <CardContent className="pt-6 pb-4 text-center">
              <TrendingUp className="h-6 w-6 mx-auto mb-2 text-[#00B4D8]" />
              <div className="text-2xl font-bold text-[#00B4D8]">{weeklyAverage}</div>
              <div className="text-xs text-gray-600">Weekly Avg</div>
            </CardContent>
          </Card>
        </div>

        {/* Quick Log Buttons */}
        <Card className="mb-6 bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardHeader>
            <CardTitle className="text-lg">Quick Log</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-3 gap-3">
              <Button
                onClick={() => handleQuickLog(250)}
                className="bg-[#00B4D8] hover:bg-[#0077B6] text-white rounded-full h-20 flex flex-col gap-1 relative overflow-hidden group"
              >
                <div className="absolute inset-0 bg-white/20 rounded-full scale-0 group-active:scale-100 transition-transform duration-300" />
                <Droplet className="h-5 w-5" />
                <span className="font-semibold">250ml</span>
              </Button>

              <Button
                onClick={() => handleQuickLog(500)}
                className="bg-[#0077B6] hover:bg-[#005A8C] text-white rounded-full h-20 flex flex-col gap-1 relative overflow-hidden group"
              >
                <div className="absolute inset-0 bg-white/20 rounded-full scale-0 group-active:scale-100 transition-transform duration-300" />
                <Droplet className="h-6 w-6" />
                <span className="font-semibold">500ml</span>
              </Button>

              <Button
                onClick={() => setCustomModalOpen(true)}
                variant="outline"
                className="border-2 border-[#00B4D8] text-[#0077B6] hover:bg-[#00B4D8]/10 rounded-full h-20 flex flex-col gap-1"
              >
                <Plus className="h-5 w-5" />
                <span className="font-semibold">Custom</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Today's Timeline */}
        <Card className="bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardHeader>
            <CardTitle className="text-lg">Today's Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            {todayLogs.length === 0 ? (
              <p className="text-gray-500 text-sm text-center py-4">No logs yet today</p>
            ) : (
              <ScrollArea className="w-full">
                <div className="flex gap-2 pb-2">
                  {todayLogs.map((log, i) => (
                    <Badge
                      key={i}
                      variant="secondary"
                      className="bg-[#00B4D8]/20 text-[#0077B6] px-3 py-2 flex-shrink-0"
                    >
                      <Clock className="h-3 w-3 mr-1 inline" />
                      {formatTime(log.timestamp)} - {log.amount}ml
                    </Badge>
                  ))}
                </div>
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      </div>
    )
  }

  // History Page Component
  function HistoryPage() {
    const days = historyTab === 'week' ? 7 : historyTab === 'month' ? 30 : 90
    const data = getHistoryData(appState.intake_log, days)
    const maxIntake = Math.max(...data.map(d => d.intake), appState.daily_goal)

    const totalIntake = data.reduce((sum, d) => sum + d.intake, 0)
    const avgDaily = totalIntake / days / 1000
    const daysMetGoal = data.filter(d => d.intake >= appState.daily_goal).length

    return (
      <div className="pb-20 px-4 pt-4">
        {/* Tab Bar */}
        <Card className="mb-6 bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardContent className="pt-6">
            <Tabs value={historyTab} onValueChange={(v) => setHistoryTab(v as any)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="week">Week</TabsTrigger>
                <TabsTrigger value="month">Month</TabsTrigger>
                <TabsTrigger value="all">All</TabsTrigger>
              </TabsList>
            </Tabs>
          </CardContent>
        </Card>

        {/* Bar Chart */}
        <Card className="mb-6 bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardHeader>
            <CardTitle className="text-lg">Daily Intake</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-64 flex items-end justify-between gap-1">
              {data.map((day, i) => {
                const height = maxIntake > 0 ? (day.intake / maxIntake) * 100 : 0
                const metGoal = day.intake >= appState.daily_goal

                return (
                  <div key={i} className="flex-1 flex flex-col items-center gap-1">
                    <div className="w-full flex flex-col justify-end h-48">
                      <div
                        className={cn(
                          "w-full rounded-t transition-all duration-300",
                          metGoal ? "bg-gradient-to-t from-[#0077B6] to-[#00B4D8]" : "bg-gray-300"
                        )}
                        style={{ height: `${height}%` }}
                      />
                    </div>
                    <div className="text-xs text-gray-600 text-center whitespace-nowrap">
                      {day.label}
                    </div>
                  </div>
                )
              })}
            </div>
            <Separator className="my-4" />
            <div className="flex items-center justify-center gap-4 text-xs">
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded bg-gradient-to-br from-[#0077B6] to-[#00B4D8]" />
                <span>Met Goal</span>
              </div>
              <div className="flex items-center gap-1">
                <div className="w-3 h-3 rounded bg-gray-300" />
                <span>Below Goal</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats Summary */}
        <Card className="mb-6 bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardHeader>
            <CardTitle className="text-lg">Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Average Daily:</span>
              <span className="font-semibold text-[#0077B6]">{avgDaily.toFixed(1)}L</span>
            </div>
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Best Streak:</span>
              <span className="font-semibold text-[#FF6B6B]">{appState.streak} days</span>
            </div>
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Total Volume:</span>
              <span className="font-semibold text-[#00B4D8]">{(totalIntake / 1000).toFixed(1)}L</span>
            </div>
            <Separator />
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Goals Met:</span>
              <span className="font-semibold text-[#0077B6]">{daysMetGoal}/{days}</span>
            </div>
          </CardContent>
        </Card>

        {/* Achievement Badges */}
        <Card className="bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardHeader>
            <CardTitle className="text-lg">Achievements</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3">
              {Object.entries(ACHIEVEMENTS).map(([key, achievement]) => {
                const earned = appState.achievements.includes(key)
                const Icon = achievement.icon

                return (
                  <div
                    key={key}
                    className={cn(
                      "p-4 rounded-xl border-2 text-center transition-all",
                      earned
                        ? "border-[#00B4D8] bg-[#00B4D8]/10"
                        : "border-gray-200 bg-gray-50 opacity-50"
                    )}
                  >
                    <Icon className={cn("h-8 w-8 mx-auto mb-2", earned ? "text-[#0077B6]" : "text-gray-400")} />
                    <div className={cn("font-semibold text-sm", earned ? "text-[#0077B6]" : "text-gray-400")}>
                      {achievement.name}
                    </div>
                    <div className="text-xs text-gray-500 mt-1">{achievement.description}</div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Settings Page Component
  function SettingsPage() {
    const goalFormula = `Weight (${appState.user_profile.weight}kg) × 35ml × Activity (${
      appState.user_profile.activityLevel === 'sedentary' ? '1.0' :
      appState.user_profile.activityLevel === 'moderate' ? '1.2' : '1.4'
    })`

    return (
      <div className="pb-20 px-4 pt-4 space-y-6">
        {/* Profile Section */}
        <Card className="bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <User className="h-5 w-5 text-[#0077B6]" />
              Profile
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                value={appState.user_profile.name}
                onChange={(e) => updateProfile({ name: e.target.value })}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="weight">Weight (kg)</Label>
              <Input
                id="weight"
                type="number"
                value={appState.user_profile.weight}
                onChange={(e) => updateProfile({ weight: parseInt(e.target.value) || 70 })}
                className="mt-1"
              />
            </div>

            <div>
              <Label htmlFor="activity">Activity Level</Label>
              <Select
                value={appState.user_profile.activityLevel}
                onValueChange={(v) => updateProfile({ activityLevel: v as any })}
              >
                <SelectTrigger id="activity" className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="sedentary">Sedentary</SelectItem>
                  <SelectItem value="moderate">Moderate</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Goal Section */}
        <Card className="bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Target className="h-5 w-5 text-[#0077B6]" />
              Daily Goal
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-gray-600">Target:</span>
              <span className="font-bold text-2xl text-[#0077B6]">
                {(appState.daily_goal / 1000).toFixed(1)}L
              </span>
            </div>
            <Separator />
            <div className="text-xs text-gray-500 bg-gray-50 p-3 rounded">
              <div className="font-semibold mb-1">Calculation:</div>
              {goalFormula}
            </div>
          </CardContent>
        </Card>

        {/* Reminder Section */}
        <Card className="bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <Clock className="h-5 w-5 text-[#0077B6]" />
              Reminders
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <Label htmlFor="reminders-enabled">Enable Reminders</Label>
              <Switch
                id="reminders-enabled"
                checked={appState.settings.remindersEnabled}
                onCheckedChange={(checked) => updateSettings({ remindersEnabled: checked })}
              />
            </div>

            <div>
              <Label>Frequency: Every {appState.settings.frequency} minutes</Label>
              <Slider
                value={[appState.settings.frequency]}
                onValueChange={([v]) => updateSettings({ frequency: v })}
                min={15}
                max={180}
                step={15}
                className="mt-2"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label htmlFor="quiet-start">Quiet Start</Label>
                <Input
                  id="quiet-start"
                  type="time"
                  value={appState.settings.quietHoursStart}
                  onChange={(e) => updateSettings({ quietHoursStart: e.target.value })}
                  className="mt-1"
                />
              </div>

              <div>
                <Label htmlFor="quiet-end">Quiet End</Label>
                <Input
                  id="quiet-end"
                  type="time"
                  value={appState.settings.quietHoursEnd}
                  onChange={(e) => updateSettings({ quietHoursEnd: e.target.value })}
                  className="mt-1"
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Appearance Section */}
        <Card className="bg-white/80 backdrop-blur-md border-[#00B4D8]/20">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              {appState.settings.theme === 'light' ? (
                <Sun className="h-5 w-5 text-[#0077B6]" />
              ) : (
                <Moon className="h-5 w-5 text-[#0077B6]" />
              )}
              Appearance
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <Label htmlFor="theme">Dark Mode</Label>
              <Switch
                id="theme"
                checked={appState.settings.theme === 'dark'}
                onCheckedChange={(checked) => updateSettings({ theme: checked ? 'dark' : 'light' })}
              />
            </div>
          </CardContent>
        </Card>

        {/* Save Button */}
        <Button className="w-full bg-[#0077B6] hover:bg-[#005A8C] text-white h-12">
          Save Settings
        </Button>
      </div>
    )
  }

  // =============================================================================
  // Main Render
  // =============================================================================

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F8FDFF] to-[#E0F4F8]">
      {/* Confetti Animation */}
      {confetti && (
        <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
          {[...Array(30)].map((_, i) => (
            <div
              key={i}
              className="absolute w-2 h-2 bg-[#00B4D8] rounded-full animate-ping"
              style={{
                left: `${Math.random() * 100}%`,
                top: `${Math.random() * 100}%`,
                animationDelay: `${Math.random() * 0.5}s`,
                animationDuration: `${1 + Math.random()}s`
              }}
            />
          ))}
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-md mx-auto">
        {currentPage === 'dashboard' && <DashboardPage />}
        {currentPage === 'history' && <HistoryPage />}
        {currentPage === 'settings' && <SettingsPage />}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 z-40">
        <div className="max-w-md mx-auto flex justify-around items-center h-16">
          <button
            onClick={() => setCurrentPage('dashboard')}
            className={cn(
              "flex flex-col items-center justify-center flex-1 h-full transition-colors",
              currentPage === 'dashboard' ? "text-[#0077B6]" : "text-gray-400"
            )}
          >
            <HomeIcon className="h-6 w-6" />
            <span className="text-xs mt-1">Dashboard</span>
          </button>

          <button
            onClick={() => setCurrentPage('history')}
            className={cn(
              "flex flex-col items-center justify-center flex-1 h-full transition-colors",
              currentPage === 'history' ? "text-[#0077B6]" : "text-gray-400"
            )}
          >
            <BarChart3 className="h-6 w-6" />
            <span className="text-xs mt-1">History</span>
          </button>

          <button
            onClick={() => setCurrentPage('settings')}
            className={cn(
              "flex flex-col items-center justify-center flex-1 h-full transition-colors",
              currentPage === 'settings' ? "text-[#0077B6]" : "text-gray-400"
            )}
          >
            <Settings className="h-6 w-6" />
            <span className="text-xs mt-1">Settings</span>
          </button>
        </div>
      </nav>

      {/* Floating Chat Bubble */}
      {!chatOpen && (
        <button
          onClick={() => setChatOpen(true)}
          className="fixed bottom-20 right-4 bg-gradient-to-br from-[#0077B6] to-[#00B4D8] text-white rounded-full w-14 h-14 flex items-center justify-center shadow-lg hover:shadow-xl transition-all z-50"
        >
          <MessageCircle className="h-6 w-6" />
        </button>
      )}

      {/* Chat Interface */}
      {chatOpen && (
        <div className="fixed inset-0 bg-white z-50 flex flex-col">
          {/* Chat Header */}
          <div className="bg-gradient-to-r from-[#0077B6] to-[#00B4D8] text-white p-4 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-lg">Hydration Coach</h2>
              <p className="text-sm text-white/80">Your personal water buddy</p>
            </div>
            <button
              onClick={() => setChatOpen(false)}
              className="p-2 hover:bg-white/10 rounded-full transition-colors"
            >
              <X className="h-6 w-6" />
            </button>
          </div>

          {/* Chat Messages */}
          <ScrollArea className="flex-1 p-4">
            <div className="space-y-4 max-w-md mx-auto">
              {appState.chat_messages.length === 0 && (
                <div className="text-center text-gray-500 py-8">
                  <MessageCircle className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                  <p className="text-sm">Start a conversation with your Hydration Coach!</p>
                </div>
              )}

              {appState.chat_messages.map((msg, i) => (
                <div
                  key={i}
                  className={cn(
                    "flex",
                    msg.role === 'user' ? "justify-end" : "justify-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[80%] rounded-2xl px-4 py-2",
                      msg.role === 'user'
                        ? "bg-gray-100 text-gray-800"
                        : "bg-gradient-to-br from-[#0077B6] to-[#00B4D8] text-white"
                    )}
                  >
                    <p className="text-sm">{msg.content}</p>
                    <p className={cn(
                      "text-xs mt-1",
                      msg.role === 'user' ? "text-gray-500" : "text-white/70"
                    )}>
                      {formatTime(msg.timestamp)}
                    </p>
                  </div>
                </div>
              ))}

              {chatLoading && (
                <div className="flex justify-start">
                  <div className="bg-gradient-to-br from-[#0077B6] to-[#00B4D8] text-white rounded-2xl px-4 py-3">
                    <Loader2 className="h-5 w-5 animate-spin" />
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>
          </ScrollArea>

          {/* Quick Replies */}
          {appState.chat_messages.length === 0 && (
            <div className="px-4 pb-2">
              <div className="max-w-md mx-auto">
                <p className="text-xs text-gray-500 mb-2">Quick actions:</p>
                <div className="flex gap-2 overflow-x-auto pb-2">
                  <Badge
                    onClick={() => handleQuickReply('Log 250ml')}
                    className="bg-[#00B4D8]/10 text-[#0077B6] hover:bg-[#00B4D8]/20 cursor-pointer px-3 py-2 flex-shrink-0"
                  >
                    Log 250ml
                  </Badge>
                  <Badge
                    onClick={() => handleQuickReply('Set new goal')}
                    className="bg-[#00B4D8]/10 text-[#0077B6] hover:bg-[#00B4D8]/20 cursor-pointer px-3 py-2 flex-shrink-0"
                  >
                    Set new goal
                  </Badge>
                  <Badge
                    onClick={() => handleQuickReply('Give me tips')}
                    className="bg-[#00B4D8]/10 text-[#0077B6] hover:bg-[#00B4D8]/20 cursor-pointer px-3 py-2 flex-shrink-0"
                  >
                    Give me tips
                  </Badge>
                </div>
              </div>
            </div>
          )}

          {/* Chat Input */}
          <div className="p-4 border-t border-gray-200">
            <div className="max-w-md mx-auto flex gap-2">
              <Input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendChatMessage(chatInput)}
                placeholder="Type a message..."
                className="flex-1"
                disabled={chatLoading}
              />
              <Button
                onClick={() => sendChatMessage(chatInput)}
                disabled={!chatInput.trim() || chatLoading}
                className="bg-[#0077B6] hover:bg-[#005A8C] text-white"
              >
                <Send className="h-5 w-5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Amount Modal */}
      <Dialog open={customModalOpen} onOpenChange={setCustomModalOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Log Custom Amount</DialogTitle>
            <DialogDescription>
              Enter the amount of water you drank in milliliters
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div>
              <Label htmlFor="custom-amount">Amount (ml)</Label>
              <Input
                id="custom-amount"
                type="number"
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value)}
                placeholder="e.g., 350"
                className="mt-1"
                autoFocus
              />
            </div>
            <div className="flex gap-2">
              <Button
                onClick={handleCustomLog}
                disabled={!customAmount || parseInt(customAmount) <= 0}
                className="flex-1 bg-[#0077B6] hover:bg-[#005A8C] text-white"
              >
                Log Water
              </Button>
              <Button
                onClick={() => {
                  setCustomModalOpen(false)
                  setCustomAmount('')
                }}
                variant="outline"
                className="flex-1"
              >
                Cancel
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
