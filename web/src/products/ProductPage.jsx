import React from 'react';

export default function ProductPage({ product }) {
  if (!product) return null;

  return (
    <main className="wrap product-page">
      <a className="product-back" href="#/"><span aria-hidden="true">←</span> All products</a>
      <header className="product-hero">
        <p className="eyebrow">{product.category}</p>
        <h1>{product.title}</h1>
        <p className="lead">{product.summary}</p>
        <div className="product-meta">
          <span className="product-status">{product.status}</span>
          <a className="product-doc-link" href="#/docs">Explore API docs <span aria-hidden="true">↗</span></a>
        </div>
      </header>

      <section className="product-overview">
        <div className="product-overview-copy">
          <p className="product-kicker">01 <span>Overview</span></p>
          <h2>Overview</h2>
          <p>{product.description}</p>
        </div>
        <aside className="product-use-note">
          <p className="product-kicker">A note on use</p>
          <h2>Use responsibly</h2>
          <p>Use Solvr only for systems you own or are explicitly authorized to test, and follow applicable laws and the destination service’s rules. Do not use it to evade access controls or abuse protections.</p>
        </aside>
      </section>

      <section className="product-details" aria-label={`${product.title} details`}>
        {product.sections.map((section) => (
          <article key={section.title}>
            <h2>{section.title}</h2>
            <p>{section.body}</p>
          </article>
        ))}
      </section>

      <nav className="product-actions" aria-label="Product resources">
        <div>
          <p className="product-kicker">Keep exploring</p>
          <h2>Build with Solvr</h2>
          <p>Review the API reference and learn how Solvr’s services fit your authorized use case.</p>
        </div>
        <div className="product-action-links">
          <a className="btn primary" href="#/docs">Read API docs <span aria-hidden="true">↗</span></a>
          <a className="btn ghost" href="#/">Explore Solvr</a>
        </div>
      </nav>
    </main>
  );
}
