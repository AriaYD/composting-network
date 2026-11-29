import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Shell } from '../components/Shell'
import { Icon } from '../components/ui'
import './apply1.css'

type Identity = 'station' | 'partner' | 'member'

const LIST: { id: Identity; icon: string; title: string; cond: string }[] = [
  { id: 'station', icon: 'home_work', title: '堆肥站', cond: '有场地和主理人，认同接收条件与记录规矩；从小规模起步也可以。' },
  { id: 'partner', icon: 'storefront', title: '伙伴商户', cond: '从两周试运行开始，物料质量责任先说清；回流是优先购买、伙伴价与寄卖。' },
  { id: 'member', icon: 'person', title: '参与成员', cond: '就近找一个站，按接收条件投递，倒料 + 盖木屑即可。' },
]

/** 设计稿 WebApply1.dc.html */
export default function Apply1() {
  const [params] = useSearchParams()
  const initial = LIST.find((x) => x.id === params.get('identity'))?.id ?? 'member'
  const [id, setId] = useState<Identity>(initial)

  return (
    <Shell page="apply1">
      <main className="wrap">
        <div className="fw">
          <nav className="steps" aria-label="申请进度">
            <span className="s on" aria-current="step">
              <b>1</b>
              <span className="tx">选身份</span>
            </span>
            <span className="ln" />
            <span className="s">
              <b>2</b>
              <span className="tx">填信息</span>
            </span>
            <span className="ln" />
            <span className="s">
              <b>3</b>
              <span className="tx">已提交</span>
            </span>
          </nav>
          <div className="card fcard">
            <h1 className="h1">申请加入</h1>
            <div className="ids" role="radiogroup" aria-label="选择身份">
              {LIST.map((it) => {
                const on = it.id === id
                return (
                  <button key={it.id} className={on ? 'idc on' : 'idc'} role="radio" aria-checked={on} onClick={() => setId(it.id)}>
                    <span className="ic">
                      <Icon name={it.icon} />
                    </span>
                    <span className="t">{it.title}</span>
                    <span className="c">{it.cond}</span>
                    <span className="ck">
                      <Icon name={on ? 'check_circle' : 'radio_button_unchecked'} />
                    </span>
                  </button>
                )
              })}
            </div>
            <div className="ffoot">
              <Link className="btn bg" to="/">
                取消
              </Link>
              <Link className="btn bp" to={`/apply/info?identity=${id}`}>
                下一步
                <Icon name="arrow_forward" />
              </Link>
            </div>
          </div>
        </div>
      </main>
    </Shell>
  )
}
