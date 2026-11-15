export function Hero() {
  return `
<section class="hero" aria-labelledby="main-content">
  <picture class="hero__media" aria-hidden="true">
    <source type="image/webp" srcset="/assets/photos/beytepe-ridge-960.webp 960w, /assets/photos/beytepe-ridge-1920.webp 1920w" sizes="100vw">
    <img class="hero__photo" src="/assets/photos/beytepe-ridge-1920.jpg" srcset="/assets/photos/beytepe-ridge-960.jpg 960w, /assets/photos/beytepe-ridge-1920.jpg 1920w" sizes="100vw" alt="" width="1920" height="1440" fetchpriority="high" loading="eager" decoding="async">
  </picture>
  <div class="hero__shade" aria-hidden="true"></div>
  <svg class="topo" id="topo" viewBox="0 0 1440 820" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg>

  <div class="wrap hero__in">
    <p class="eyebrow rise">2nd International Conference</p>
    <h1 id="main-content" tabindex="-1" class="rise">Green Chemistry <em>&amp;</em> Sustainable Technologies</h1>

    <div class="cta rise">
      <button type="button" class="btn start-btn" data-open-abstract>
        <span class="text">Submit Abstract</span>
        <span class="btn-icon" aria-hidden="true">
          <svg class="svg" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg">
            <path d="M779.180132 473.232045 322.354755 16.406668c-21.413706-21.413706-56.121182-21.413706-77.534887 0-21.413706 21.413706-21.413706 56.122205 0 77.534887l418.057421 418.057421L244.819868 930.057421c-21.413706 21.413706-21.413706 56.122205 0 77.534887 10.706853 10.706853 24.759917 16.059767 38.767955 16.059767s28.061103-5.353938 38.767955-16.059767L779.180132 550.767955C800.593837 529.35425 800.593837 494.64575 779.180132 473.232045z"/>
          </svg>
        </span>
        <span class="circle-overlay" aria-hidden="true"></span>
      </button>
      <button type="button" class="btn btn--line" id="heroAuthBtn" data-open-auth="register">Sign In / Register</button>
    </div>
  </div>
</section>`;
}
