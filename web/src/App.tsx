import { Suspense, lazy, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { RequireAuth } from './lib/auth'

// 每个页面对应一张设计稿，见各文件头部注释
const MapPage = lazy(() => import('./pages/Map'))
const Station = lazy(() => import('./pages/Station'))
const Partner = lazy(() => import('./pages/Partner'))
const Login = lazy(() => import('./pages/Login'))
const Record = lazy(() => import('./pages/Record'))
const Mine = lazy(() => import('./pages/Mine'))
const Profile = lazy(() => import('./pages/Profile'))
const Feed = lazy(() => import('./pages/Feed'))
const FeedPost = lazy(() => import('./pages/FeedPost'))
const ActivityDetail = lazy(() => import('./pages/ActivityDetail'))
const ActivityPublish = lazy(() => import('./pages/ActivityPublish'))
const NewsPublish = lazy(() => import('./pages/NewsPublish'))
const Community = lazy(() => import('./pages/Community'))
const TaskPublish = lazy(() => import('./pages/TaskPublish'))
const TaskDetail = lazy(() => import('./pages/TaskDetail'))
const EventPublish = lazy(() => import('./pages/EventPublish'))
const Apply1 = lazy(() => import('./pages/Apply1'))
const Apply2 = lazy(() => import('./pages/Apply2'))
const ApplyDone = lazy(() => import('./pages/ApplyDone'))
const Host = lazy(() => import('./pages/Host'))
const Expert = lazy(() => import('./pages/Expert'))
const Admin = lazy(() => import('./pages/Admin'))
const ProfileEdit = lazy(() => import('./pages/ProfileEdit'))
const Review = lazy(() => import('./pages/Review'))

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])
  return null
}

export default function App() {
  return (
    <Suspense fallback={null}>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<MapPage />} />
        <Route path="/stations/:id" element={<Station />} />
        <Route path="/partners/:id" element={<Partner />} />
        <Route path="/login" element={<Login />} />
        <Route path="/record" element={<RequireAuth><Record /></RequireAuth>} />
        <Route path="/mine" element={<RequireAuth><Mine /></RequireAuth>} />
        <Route path="/u/:id" element={<Profile />} />

        <Route path="/feed" element={<Feed />} />
        <Route path="/feed/news/new" element={<RequireAuth roles={['admin']}><NewsPublish /></RequireAuth>} />
        <Route path="/feed/news/:id" element={<FeedPost />} />
        <Route path="/feed/activities/new" element={<RequireAuth roles={['admin']}><ActivityPublish /></RequireAuth>} />
        <Route path="/activities/:id" element={<ActivityDetail />} />

        <Route path="/community" element={<Community />} />
        <Route path="/community/tasks/new" element={<RequireAuth><TaskPublish /></RequireAuth>} />
        <Route path="/community/events/new" element={<RequireAuth><EventPublish /></RequireAuth>} />
        <Route path="/tasks/:id" element={<TaskDetail />} />

        <Route path="/apply" element={<RequireAuth><Apply1 /></RequireAuth>} />
        <Route path="/apply/info" element={<RequireAuth><Apply2 /></RequireAuth>} />
        <Route path="/apply/done" element={<RequireAuth><ApplyDone /></RequireAuth>} />

        <Route path="/workbench/host" element={<RequireAuth roles={['host', 'admin']}><Host /></RequireAuth>} />
        <Route path="/workbench/expert" element={<RequireAuth roles={['expert', 'admin']}><Expert /></RequireAuth>} />
        <Route path="/workbench/admin" element={<RequireAuth roles={['admin']}><Admin /></RequireAuth>} />
        <Route path="/workbench/profiles" element={<RequireAuth><ProfileEdit /></RequireAuth>} />
        <Route path="/workbench/profiles/:stationId" element={<RequireAuth><ProfileEdit /></RequireAuth>} />
        <Route path="/workbench/review" element={<RequireAuth roles={['admin']}><Review /></RequireAuth>} />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
