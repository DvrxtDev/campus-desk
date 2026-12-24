import React, { useState } from "react";
import { useLocale } from "../locale.jsx";
import { auditDetail } from "../translate.js";
import { request, useData, ref, time } from "../client.js";
import { Photo, Status, PageTitle, Load, ErrorText, useAction, useReveal, Empty } from "../ui.jsx";

const states = ["Awaiting intake", "In storage", "Ready for pickup", "Returned", "Archived"];

export function Operations({ token, params }) {
  const { t } = useLocale();
  const selected = params.get("item");
  const data = useData("operations" + (selected ? "/" + selected : ""),token);
  const [query,setQuery] = useState("");
  const [desk,setDesk] = useState("");
  const [filter,setFilter] = useState("");
  const [notice,setNotice] = useState(null);
  const noticePlace = useReveal(notice);
  const [shown,setShown] = useState(selected);
  if (shown !== selected) {
    setShown(selected);
    setNotice(null);
  }
  return <>
    <PageTitle tag={t("Staff workspace")} title={t("Physical inventory")} action={<button onClick={data.reload}>{t("Refresh")}</button>}>
      {t("Confirm intake, track storage and manage unclaimed property.")}
    </PageTitle>
    {notice && <p className="callout" role="status" ref={noticePlace}>{t(notice.text)}</p>}
    <Load state={data}>
      {({items,desks,staff,history}) => {
        if(selected) return <>
          <a className="text back" href="#/operations">{t("Back to inventory")}</a>
          <InventoryDetail key={items[0].id+":"+items[0].inventory_revision} item={items[0]} staff={staff} history={history} token={token} done={()=>{setNotice({text:"Inventory updated."});data.reload();}} />
        </>;
        const scoped=items.filter(i=>!desk||String(i.desk_id)===desk);
        const rows=scoped.filter(i=>(!filter||i.status===filter)&&[ref(i.id),i.title,i.category,i.storage_slot,i.assigned_name,t(i.desk_name),i.building].some(s=>String(s||"").toLowerCase().includes(query.toLowerCase())));
        const counts=states.map(s=>scoped.filter(i=>i.status===s).length);
        return <>
          <div className="inventory-summary">
            {states.map((state,index)=><button key={state} aria-pressed={filter===state} className={filter===state?"current":""} onClick={()=>setFilter(filter===state?"":state)}><span>{t(state)}</span><strong>{counts[index]}</strong></button>)}
          </div>
          <div className="ops-toolbar">
            <label>{t("Search inventory")}<input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t("Item, reference or storage slot")} /></label>
            <label>{t("Collection desk")}<select value={desk} onChange={e=>setDesk(e.target.value)}><option value="">{t("All desks")}</option>{desks.map(d=><option value={d.id} key={d.id}>{t(d.name)}</option>)}</select></label>
            <label>{t("Status")}<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{t("All statuses")}</option>{states.map(s=><option key={s} value={s}>{t(s)}</option>)}</select></label>
          </div>
          <p className="record-meta">{rows.length} {t("inventory records")} · {t("Holding age uses the confirmed intake date.")}</p>
          {!rows.length ? <Empty icon="archive" title={t("No records in this view")} /> : <div className="paper ops-table-wrap"><table className="ops-table"><thead><tr>{["Item","Collection desk","Storage slot","Assigned staff","Days held","Status"].map(s=><th key={s}>{t(s)}</th>)}</tr></thead>
            <tbody>{rows.map(item=><tr key={item.id}>
              <td><a className="ops-item" href={"#/operations?item="+item.id}><Photo item={item}/><span><small>{ref(item.id)}</small><strong>{item.title}</strong></span></a></td>
              <td>{t(item.desk_name)}</td><td>{item.storage_slot||"—"}</td><td>{item.assigned_name||"—"}</td><td>{item.days_held===null||["Returned","Archived"].includes(item.status)?"—":item.days_held}</td><td><Status value={item.status}/></td>
            </tr>)}</tbody></table></div>}
          <p className="record-note">{t("Archive decisions are manual. This student demo does not establish an official retention policy.")}</p>
          <p className="record-note">{t("Collection desks are demonstration locations; opening hours and room numbers are not verified.")}</p>
        </>;
      }}
    </Load>
  </>;
}

function InventoryDetail({item,staff,history,token,done}) {
  const {t,language}=useLocale();
  const action=useAction();
  const [slot,setSlot]=useState(item.storage_slot||"");
  const [assignee,setAssignee]=useState(item.assigned_staff_id||"");
  const [reason,setReason]=useState("");
  const active=!["Returned","Archived"].includes(item.status);
  function submit(mode,extra={}) {
    action.run(async()=>{await request("operations/"+item.id,token,"PATCH",{action:mode,revision:item.inventory_revision,...extra});done();});
  }
  return <div className="ops-detail">
    <article className="paper">
      <header className="record-name"><Photo item={item}/><div><p className="record-meta">{ref(item.id)} · {t(item.category)}</p><h2>{item.title}</h2><p>{t(item.building)} · {t(item.room)}</p></div><Status value={item.status}/></header>
      <dl className="ops-facts"><div><dt>{t("Collection desk")}</dt><dd>{t(item.desk_name)}</dd></div><div><dt>{t("Intake confirmed")}</dt><dd>{item.intake_at?time(item.intake_at,language):t("Not yet received")}</dd></div><div><dt>{t("Storage slot")}</dt><dd>{item.storage_slot||"—"}</dd></div><div><dt>{t("Assigned staff")}</dt><dd>{item.assigned_name||"—"}</dd></div></dl>
      <div className="buttons"><a className="button" href={"#/item/"+item.id}>{t("View listing")}</a><a className="button" href={"#/staff?item="+item.id}>{t("View claims")} ({item.pending_claims})</a></div>
      <ErrorText>{action.error}</ErrorText>
      {active && <form className="ops-form" onSubmit={e=>{e.preventDefault();submit(item.intake_at?"storage":"intake",{storage_slot:slot,assigned_staff_id:assignee||null});}}>
        <h3>{t(item.intake_at?"Update storage":"Confirm physical intake")}</h3>
        <p className="record-note">{t(item.intake_at?"Record a shelf change or assign a responsible member of staff.":"Confirm only when the physical item is at this collection desk.")}</p>
        <label>{t("Storage slot")}<input value={slot} onChange={e=>setSlot(e.target.value)} required maxLength={60} placeholder="A-03 / Locker 12"/></label>
        <label>{t("Assigned staff")}<select value={assignee} onChange={e=>setAssignee(e.target.value)}><option value="">{t("Unassigned")}</option>{staff.filter(s=>s.desk_id===item.desk_id).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
        <button className="primary" disabled={action.busy}>{t(item.intake_at?"Save storage":"Confirm intake")}</button>
      </form>}
      {item.status==="In storage"&&!item.active_claim&&<form className="ops-form" onSubmit={e=>{e.preventDefault();submit("archive",{reason});}}><h3>{t("Unclaimed item management")}</h3><p className="record-note">{t("Archive removes the listing from public search but preserves custody history. It does not record disposal.")}</p><label>{t("Archive reason")}<textarea required minLength={3} maxLength={280} value={reason} onChange={e=>setReason(e.target.value)}/></label><button disabled={action.busy}>{t("Archive item")}</button></form>}
      {item.status==="Archived"&&<div className="ops-form"><h3>{t("Archive reason")}</h3><p>{item.archive_reason}</p><button disabled={action.busy} onClick={()=>submit("restore")}>{t("Restore listing")}</button></div>}
    </article>
    <aside className="paper ops-history"><h2>{t("Custody history")}</h2><p className="record-note">{t("Recorded events are tied to the acting staff account.")}</p>
    {history.length?<ol>{history.map(e=><li key={e.id}><strong>{t(e.event)}</strong><small>{e.actor} · {time(e.created_at,language)}</small>{e.detail&&<p>{auditDetail(e.detail,t)}</p>}</li>)}</ol>:<p className="record-note">{t("No custody events yet.")}</p>}</aside>
  </div>;
}
