// The site's 404, kept inside the site's own header and footer.
export default function NotFound() {
  return (
    <div className="bl-page bl-page-plain">
      <section className="bl-wrap flex min-h-[70svh] flex-col justify-center pb-24 pt-[calc(var(--bl-header)+4rem)]">
        <p className="bl-label text-tan">404</p>
        <h1 className="bl-h2 mt-6">This page could not be found.</h1>
      </section>
    </div>
  )
}
