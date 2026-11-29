import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Icon } from '../components/ui'
import { useMe } from '../lib/auth'
import './login.css'

const ERRORS: Record<string, string> = {
  denied: '你取消了授权',
  state: '登录已过期，请重新登录',
  exchange: 'Semi 登录没有成功，请再试一次',
  userinfo: 'Semi 登录没有成功，请再试一次',
}

/** 设计稿 WebLogin.dc.html；登录方式按要求换成 Semi */
export default function Login() {
  const { me, loading } = useMe()
  const [params] = useSearchParams()
  const [agreed, setAgreed] = useState(false)
  const [agreeErr, setAgreeErr] = useState(false)
  const raw = params.get('next') ?? '/'
  const next = /^\/(?![/\\])/.test(raw) ? raw : '/'
  const error = ERRORS[params.get('error') ?? '']

  const login = () => {
    if (!agreed) return setAgreeErr(true)
    // 交给服务端发起 Semi 授权，完成后回到 next
    window.location.assign(`/auth/semi/start?next=${encodeURIComponent(next)}`)
  }

  return (
    <div className="app pg-login">
      <main className="login">
        <section className="brandp">
          <Link className="back" to="/">
            <Icon name="arrow_back" />
            返回
          </Link>
          <span className="ring" style={{ width: 520, height: 520, right: -180, bottom: -200 }} />
          <span className="ring" style={{ width: 340, height: 340, right: -90, bottom: -110 }} />
          <div className="lg">
            <Icon name="eco" />
          </div>
          <h1>孢子堆肥网络</h1>
          <p>一桶厨余的旅程</p>
        </section>
        <section className="formp">
          <div className="lcard">
            {loading ? null : me ? (
              <div className="okc">
                <div className="c">
                  <Icon name="check" />
                </div>
                <h2 className="h1" style={{ fontSize: 24 }}>
                  登录成功
                </h2>
                <div className="mu" style={{ marginTop: 6 }}>
                  已保持登录
                </div>
                <div style={{ display: 'flex', gap: 10, justifyContent: 'center', marginTop: 24 }}>
                  <Link className="btn bg" to="/apply">
                    申请加入
                  </Link>
                  <Link className="btn bp" to="/record">
                    继续记一笔
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <h2 className="h1" style={{ fontSize: 26 }}>
                  登录 / 注册
                </h2>
                <button className="btn bp" style={{ width: '100%', marginTop: 22, height: 48 }} onClick={login}>
                  <Icon name="verified_user" />
                  使用 Semi 登录
                </button>
                {error && (
                  <div className="err" role="alert">
                    <Icon name="error" />
                    {error}
                  </div>
                )}
                <div className="agree">
                  <button
                    className="cbx"
                    role="checkbox"
                    aria-checked={agreed}
                    aria-label="同意协议"
                    onClick={() => {
                      setAgreed(!agreed)
                      setAgreeErr(false)
                    }}
                  >
                    <Icon name={agreed ? 'check_box' : 'check_box_outline_blank'} />
                  </button>
                  <span>
                    我已阅读并同意<a href="#">《用户协议》</a>和<a href="#">《隐私政策》</a>
                  </span>
                </div>
                {agreeErr && (
                  <div className="err" role="alert">
                    <Icon name="error" />
                    请先勾选同意协议
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </main>
    </div>
  )
}
