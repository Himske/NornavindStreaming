export default function LoadingSpinner({ label = 'Loading...' }) {
  return (
    <div className="row-state loading-state" role="status">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
