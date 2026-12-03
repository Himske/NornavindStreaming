export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-content">
        <span>&copy; {new Date().getFullYear()} Nornavind Streaming</span>
        <a href="#top">Back to top &uarr;</a>
        <span>This product uses the TMDB API but is not endorsed or certified by TMDB.</span>
      </div>
    </footer>
  )
}
