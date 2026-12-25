# Backend Engineering Lab

60 interactive educational simulations for Java, Spring Boot, databases and distributed systems. Nine topic groups cover Spring and Java, concurrency, REST, persistence, distributed systems, reliability, Kafka, security, and operations. Each lab offers adjustable inputs, step-by-step failure/protection modes, Java/SQL examples, an interview question and local notes. These are deterministic browser simulations, not actual Java runtime or real infrastructure benchmarks. Example snippets omit domain classes, imports, configuration and integration tests as appropriate.

## Run locally

Use any static web server, for example:

```sh
python3 -m http.server 8080 --directory dist
```

Open http://localhost:8080. No backend, account or dependencies required.

## Test

```sh
node test.mjs
```

## Deploy on GitHub Pages

Publish the files in `dist/` with a GitHub Pages Actions workflow. The site has relative assets and no credentials. Progress, answers, notes and the theme are kept in localStorage on the current browser only.

In GitHub repository Settings → Pages, choose GitHub Actions as the source. A push to main will run the provided test and deploy workflow.

Learning content and simulations are original. General dashboard layout reference: [build-dashboard](https://keolibrary.store/library/build-dashboard), Anthropic (Apache-2.0), as indexed in KEO Library.
