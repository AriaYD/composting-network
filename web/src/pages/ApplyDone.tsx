import { Link } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { Icon } from '../components/ui'
import { useMe } from '../lib/auth'
import './apply-done.css'

/** 设计稿 WebApplyDone.dc.html */
export default function ApplyDone() {
  const { me } = useMe()

  return (
    <Shell page="apply-done">
      <main className="wrap">
        <div className="fw">
          <nav className="steps" aria-label="申请进度">
            <span className="s dn">
              <b>
                <Icon name="check" />
              </b>
              <span className="tx">选身份</span>
            </span>
            <span className="ln dn" />
            <span className="s dn">
              <b>
                <Icon name="check" />
              </b>
              <span className="tx">填信息</span>
            </span>
            <span className="ln dn" />
            <span className="s on" aria-current="step">
              <b>3</b>
              <span className="tx">已提交</span>
            </span>
          </nav>
          <div className="card done">
            <div className="c">
              <Icon name="check" />
            </div>
            <h1 className="h1">申请已收到</h1>
            {me?.phone && (
              <div className="mu" style={{ marginTop: 8, fontSize: 14.5 }}>
                我们会通过 {me.phone} 联系你
              </div>
            )}
            <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 28, flexWrap: 'wrap' }}>
              <Link className="btn bg" to="/community">
                先去社区看看
              </Link>
              <Link className="btn bp" to="/">
                回到地图
              </Link>
            </div>
          </div>
        </div>
      </main>
    </Shell>
  )
}
