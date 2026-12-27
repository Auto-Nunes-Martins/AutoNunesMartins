<script lang="ts">
  import { logoDark, logoDarkSrcset } from '$lib/localAssets';
  import { standContact } from '../contact/standContact';
  let { book = false }: { book?: boolean } = $props();
</script>

{#snippet brand()}
  <img
    alt={standContact.name}
    src={logoDark}
    srcset={logoDarkSrcset}
    sizes="(max-width: 720px) 140px, 210px"
    width="360"
    height="152"
  />
{/snippet}

{#snippet roofline()}
  <svg
    class="roof"
    viewBox="0 0 550 138"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    <path
      d="M-21 101C57 72 102 83 165 51C230 19 265 15 350 45Q387 58 423 62C310 53 302 15 185 50Q237 23 299 25C173 1 152 77 -21 101Z"
    />
    <path
      d="M-4 114C79 74 144 62 221 76C338 97 400 74 563 109C439 58 422 83 302 63C204 47 127 48 -4 114Z"
    />
  </svg>
{/snippet}

{#if book}
  <div class="binding" aria-hidden="true">
    <div class="book">
      <div class="leaves"></div>
      <div class="cover">
        {@render brand()}
        <span>Garantia<span>.</span></span>
        {@render roofline()}
      </div>
    </div>
  </div>
{:else}
  <div class="stationery">
    <address class="card">
      {@render brand()}
      {@render roofline()}
      <div class="contact-list">
        {#each [standContact.phone, standContact.additionalPhone] as phone}
          {#if phone}<a href={'tel:' + phone.international}>{phone.display}</a>{/if}
        {/each}
        {#if standContact.email}
          <a class="address" href={'mailto:' + standContact.email}>{standContact.email}</a>
        {/if}
      </div>
    </address>
  </div>
{/if}

<style>
  .binding,
  .stationery {
    --matte: linear-gradient(137deg, #34373b 0%, #17191c 44%, #0d0e10 80%, #15171b);
    position: relative;
    container-type: inline-size;
    isolation: isolate;
    margin-inline: auto;
  }
  .binding {
    width: min(64%, 336px);
  }
  .stationery {
    width: min(88%, 494px);
  }
  img {
    display: block;
    height: auto;
  }
  .book,
  .card {
    position: relative;
    box-sizing: border-box;
    box-shadow:
      0 0.7cqw 0.65cqw #11111150,
      0 3cqw 4cqw -1.3cqw #11111160,
      2cqw 7cqw 10cqw -3cqw #10111466;
  }
  .book {
    aspect-ratio: 0.774;
    transform: perspective(1600px) rotateY(-12deg) rotateZ(-9deg);
    background: #07080a;
    border-radius: 2.8cqw 1cqw 1.5cqw 2.8cqw;
  }
  .leaves {
    position: absolute;
    inset: 3% 1.1% 0.6% 2%;
    border-radius: 0 0 1.2cqw 2cqw;
    background:
      linear-gradient(
        90deg,
        #151618 1.1%,
        #a7a399 4%,
        transparent 23%,
        #0001 93%,
        #aaa8a1 99%,
        #71706e
      ),
      repeating-linear-gradient(#edebe8 0px, #dbd7d1 0.4px, #cac8c0 1px, #c0bdb4 1.8px);
    box-shadow: inset 0 0 3px #0008;
  }
  .cover,
  .card {
    background: var(--matte);
    color: #f9f9f8;
    overflow: hidden;
  }
  .cover {
    position: absolute;
    inset: 0 0 3% 0;
    border-radius: 2.5cqw 1cqw 1cqw 2.5cqw;
    box-shadow:
      inset 0 1px 2px #ffffff90,
      inset 0 -2px 3px #000,
      0 2px 4px #0007;
  }
  .cover::after {
    content: '';
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      #02020477,
      #ffffff2b 1.8%,
      #0003 4%,
      #0001 5%,
      #fff1 5.6%,
      #0008 6.4%,
      #fff1 7.3%,
      transparent 9%
    );
    pointer-events: none;
  }
  .cover img {
    width: 46%;
    margin: 9% 0 0 10%;
  }
  .cover > span {
    display: block;
    margin: 15% 13%;
    font-size: 15.5cqw;
    font-weight: 500;
    letter-spacing: -0.06em;
    text-shadow:
      0 -0.13cqw 0.25cqw #000,
      0 0.16cqw 0.24cqw #fff6;
  }
  .cover span span {
    color: #ef1321;
  }
  .roof {
    display: block;
    position: absolute;
    pointer-events: none;
  }
  .book .roof {
    fill: #d80713;
    bottom: 7%;
    width: 147%;
    left: -5%;
    filter: drop-shadow(0 -0.3cqw 0.12cqw #0005) drop-shadow(0 0.15cqw 0 #fff2);
  }
  .card {
    aspect-ratio: 1.75;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    font-style: normal;
    transform: perspective(1900px) rotateY(-6deg) rotateZ(-4deg);
    margin: 0;
    padding: 4% 7% 4%;
    border-radius: 0.9cqw;
    border-top: 1px solid #fff4;
    border-bottom: 0.55cqw solid #970813;
  }
  .card img {
    width: 46%;
    margin-left: -3%;
  }
  .card .roof {
    width: 52%;
    right: 0;
    top: 11%;
    fill: #ffffff1a;
  }
  .contact-list {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0 3cqw;
  }
  .card a {
    position: relative;
    display: flex;
    align-items: center;
    min-height: 44px;
    font-size: 4.15cqw;
    line-height: 1.25;
    font-weight: 550;
    color: inherit;
    letter-spacing: -0.018em;
    white-space: nowrap;
    width: fit-content;
    text-decoration: none;
  }

  a.address {
    grid-column: 1/-1;
    color: #e2e2e2;
    font-weight: 400;
  }
  .card a:focus-visible {
    outline-color: #fff;
    outline-offset: 3px;
  }
  @media (hover: hover) {
    .card a:hover {
      text-decoration: underline;
      text-underline-offset: 0.2em;
    }
  }
  @media (max-width: 800px) {
    .binding {
      width: min(55%, 238px);
    }
    .stationery {
      width: min(95%, 405px);
    }
    .card {
      transform: rotate(-2.5deg);
    }
    .contact-list {
      column-gap: 2cqw;
    }
    .card a {
      font-size: 4.52cqw;
    }
  }
  @container (max-width: 340px) {
    .card {
      aspect-ratio: auto;
      transform: none;
    }
    .contact-list {
      margin-top: 3cqw;
      row-gap: 3px;
      grid-template-columns: 1fr;
    }
    .card a {
      width: 100%;
      font-size: 16px;
    }
    .card a + a {
      border-top: 1px solid #fff3;
      width: auto;
    }
  }
  @media (prefers-reduced-motion: no-preference) {
    .book,
    .card {
      transition: transform 0.65s cubic-bezier(0.16, 0.76, 0.24, 1);
    }
    @media (hover: hover) {
      .binding:hover .book,
      .stationery:hover .card {
        transform: perspective(1600px) rotate(-1deg);
      }
    }
    .card:has(:focus-visible) {
      transform: rotate(0);
    }
    @container (max-width:340px) {
      .stationery .card {
        transition: none;
        transform: none;
      }
    }
    @supports (animation-timeline: view()) {
      .binding,
      .stationery {
        animation: settle linear both;
        animation-timeline: view();
        animation-range: entry 0% entry 100%;
      }
      .stationery {
        --tilt: 0deg;
      }
      @keyframes settle {
        from {
          transform: translateY(10px) rotate(var(--tilt, -2.5deg));
        }
        to {
          transform: translateY(0) rotate(0);
        }
      }
    }
  }
</style>
