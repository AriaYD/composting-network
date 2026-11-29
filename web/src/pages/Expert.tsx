import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { RoleLinks } from '../components/RoleSwitch'
import { Shell } from '../components/Shell'
import { Empty, ErrorLine, Icon } from '../components/ui'
import { useWorkQueue } from '../components/workQueue'
import { api, errorText } from '../lib/api'
import { useMe } from '../lib/auth'
import type { UserRef } from '../lib/types'
import './expert.css'

type ExpertData = {
  kpi: { tests: number; unanswered: number; endorsed: number; cards: number }
  tests: { id: string; stationName: string; roundTitle: string }[]
  questions: { id: string; title: string; asker: UserRef }[]
}

const formStyle = { display: 'flex', flexDirection: 'column', gap: 8, paddingBottom: 11 } as const
const btnRow = { display: 'flex', gap: 8, justifyContent: 'flex-end' } as const

/** 设计稿 WebExpert.dc.html */
export default function Expert() {
  const { me } = useMe()
  const qc = useQueryClient()
  const q = useQuery({ queryKey: ['workbench-expert'], queryFn: () => api.get<ExpertData>('/api/workbench/expert') })
  const data = q.data
  const tests = useWorkQueue(data?.tests)
  const qas = useWorkQueue(data?.questions)
  const refetch = () => qc.invalidateQueries({ queryKey: ['workbench-expert'] })

  // 录入检测
  const [testId, setTestId] = useState<string | null>(null)
  const [temperature, setTemperature] = useState('')
  const [moisture, setMoisture] = useState('')
  const [maturity, setMaturity] = useState('')
  const [pass, setPass] = useState(true)
  const openTest = (id: string) => {
    setTestId(id)
    setTemperature('')
    setMoisture('')
    setMaturity('')
    setPass(true)
    saveTest.reset()
  }
  const saveTest = useMutation({
    mutationFn: (id: string) => api.post(`/api/test-requests/${id}/result`, { temperature, moisture, maturity, pass }),
    onSuccess: (_r, id) => {
      tests.mark(id, '已录入')
      setTestId(null)
      void refetch()
    },
  })

  // 回答问题
  const [qaId, setQaId] = useState<string | null>(null)
  const [text, setText] = useState('')
  const openQa = (id: string) => {
    setQaId(id)
    setText('')
    saveAnswer.reset()
  }
  const saveAnswer = useMutation({
    mutationFn: (id: string) => api.post(`/api/questions/${id}/answers`, { text }),
    onSuccess: (_r, id) => {
      qas.mark(id, '已回答')
      setQaId(null)
      void refetch()
      void qc.invalidateQueries({ queryKey: ['questions'] })
    },
  })

  return (
    <Shell page="expert">
      <main className="wrap">
        <div className="wh">
          <h1 className="h1">专家工作台</h1>
          {me?.title && <span className="tag t-o">{me.title}</span>}
          <nav className="seg" aria-label="身份切换">
            <RoleLinks current="expert" itemClass={(on) => (on ? 'on' : undefined)} />
          </nav>
        </div>
        {q.isError && <Empty>工作台加载失败</Empty>}
        {data && (
          <>
            <div className="kpis">
              <div className="card kpi warn">
                <span className="ic">
                  <Icon name="science" />
                </span>
                <span>
                  <b>{tests.left}</b>
                  <span>待检测</span>
                </span>
              </div>
              <div className="card kpi warn">
                <span className="ic">
                  <Icon name="forum" />
                </span>
                <span>
                  <b>{qas.left}</b>
                  <span>问答待答</span>
                </span>
              </div>
              <div className="card kpi">
                <span className="ic">
                  <Icon name="verified" />
                </span>
                <span>
                  <b>{data.kpi.endorsed}</b>
                  <span>已认可回答</span>
                </span>
              </div>
              <div className="card kpi">
                <span className="ic">
                  <Icon name="menu_book" />
                </span>
                <span>
                  <b>{data.kpi.cards}</b>
                  <span>签发科普卡</span>
                </span>
              </div>
            </div>
            <div className="qgrid">
              <div className="card q">
                <div className="qh">
                  <span className="h2">待检测</span>
                  <span className={tests.cntClass}>{tests.left}</span>
                </div>
                {tests.list.map((it) => {
                  const done = tests.doneText(it.id)
                  return (
                    <div key={it.id}>
                      <div className="qi">
                        <span className="tx">
                          {it.stationName} · {it.roundTitle}
                          <small>主理人申请腐熟检测</small>
                        </span>
                        <button className={done ? 'sm done' : 'sm'} onClick={() => !done && openTest(it.id)}>
                          {done ?? '录入'}
                        </button>
                      </div>
                      {/* 设计稿没有录入表单：检测结果必须在这里填写 */}
                      {testId === it.id && !done && (
                        <div style={formStyle}>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                            <label className="mu">
                              温度
                              <input className="input" placeholder="38°C" maxLength={20} value={temperature} onChange={(e) => setTemperature(e.target.value)} />
                            </label>
                            <label className="mu">
                              湿度
                              <input className="input" placeholder="适中" maxLength={20} value={moisture} onChange={(e) => setMoisture(e.target.value)} />
                            </label>
                          </div>
                          <label className="mu">
                            腐熟情况
                            <input className="input" placeholder="已腐熟" maxLength={40} required value={maturity} onChange={(e) => setMaturity(e.target.value)} />
                          </label>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }} role="radiogroup" aria-label="检测结论">
                            <button className={pass ? 'chip on' : 'chip'} role="radio" aria-checked={pass} onClick={() => setPass(true)}>
                              达标
                            </button>
                            <button className={pass ? 'chip' : 'chip on'} role="radio" aria-checked={!pass} onClick={() => setPass(false)}>
                              未达标
                            </button>
                          </div>
                          <ErrorLine text={saveTest.isError ? errorText(saveTest.error) : null} />
                          <div style={btnRow}>
                            <button className="sm o" onClick={() => setTestId(null)}>
                              取消
                            </button>
                            <button className="sm" disabled={saveTest.isPending} onClick={() => saveTest.mutate(it.id)}>
                              保存
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
                {tests.list.length === 0 && <div className="empty">暂无待办</div>}
              </div>
              <div className="card q">
                <div className="qh">
                  <span className="h2">问答待答</span>
                  <span className={qas.cntClass}>{qas.left}</span>
                </div>
                {qas.list.map((it) => {
                  const done = qas.doneText(it.id)
                  return (
                    <div key={it.id}>
                      <div className="qi">
                        <span className="tx">
                          {it.title}
                          <small>{it.asker.name} 提问</small>
                        </span>
                        <button className={done ? 'sm done' : 'sm'} onClick={() => !done && openQa(it.id)}>
                          {done ?? '回答'}
                        </button>
                      </div>
                      {/* 设计稿没有回答输入框：回答必须在这里填写 */}
                      {qaId === it.id && !done && (
                        <div style={formStyle}>
                          <textarea className="input" aria-label="回答" style={{ height: 96 }} value={text} onChange={(e) => setText(e.target.value)} />
                          <ErrorLine text={saveAnswer.isError ? errorText(saveAnswer.error) : null} />
                          <div style={btnRow}>
                            <button className="sm o" onClick={() => setQaId(null)}>
                              取消
                            </button>
                            <button className="sm" disabled={saveAnswer.isPending} onClick={() => saveAnswer.mutate(it.id)}>
                              提交
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )
                })}
                {qas.list.length === 0 && <div className="empty">暂无待办</div>}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="card q">
                  <div className="qh">
                    <span className="h2">快捷入口</span>
                  </div>
                  <div className="links">
                    <Link className="btn bp" to="/community?tab=qa">
                      <Icon name="forum" />
                      去社区 · 问答
                    </Link>
                    <Link className="btn bg" to="/community?tab=qa">
                      <Icon name="science" />
                      录入检测记录
                    </Link>
                  </div>
                </div>
                <div className="card q">
                  <div className="qh">
                    <span className="h2">后续开放</span>
                  </div>
                  <div className="lockr">
                    <span>论坛</span>
                    <span className="tag t-lock">未开放</span>
                  </div>
                  <div className="lockr">
                    <span>伙伴自助后台</span>
                    <span className="tag t-lock">未开放</span>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
    </Shell>
  )
}
