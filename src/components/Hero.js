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
      <button type="button" class="btn btn--red" data-open-abstract>Submit Abstract <span aria-hidden="true">→</span></button>
      <button type="button" class="btn btn--line" id="heroAuthBtn" data-open-auth="register">Sign In / Register</button>
    </div>
  </div>
</section>`;
}
