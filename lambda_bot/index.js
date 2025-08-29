const puppeteer = require("puppeteer");
const fs = require('fs')

require("dotenv").config();

const API_KEY= process.env.GOOGLE_API_KEY;

// async function llama2_request(prompt){
//     console.log("Next page")

//     const url= `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-pro:generateContent?key=${API_KEY}`;
//     const headers={
//         "Content-type": "application/json",
//     }

//     const payload={
//        contents: [
//       {
//         parts: [
//           { text: prompt }
//         ]
//       }
//     ]
//     }

//     try {
//     const response = await fetch(url, {
//       method: "POST",
//       headers: headers,
//       body: JSON.stringify(payload)
//     });

//     const result =await response.json()

//     const output = result.candidates?.[0]?.content?.parts?.[0]?.text || "No response";

//     return output
// }catch (error) {
//     console.error("Gemini API Error:", error);
//     return "Error occurred!";
// }
// }

async function llama2_request(prompt) {
    console.log("Making API request...");
    console.log("Prompt being sent:", prompt.substring(0, 200) + "...");

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent?key=${API_KEY}`;
    const headers = {
        "Content-type": "application/json",
    }

    const payload = {
        contents: [
            {
                parts: [
                    { text: prompt }
                ]
            }
        ],
    }

    try {
        const response = await fetch(url, {
            method: "POST",
            headers: headers,
            body: JSON.stringify(payload)
        });

        const result = await response.json();
        
        // Detailed logging
        console.log("Full API Response:", JSON.stringify(result, null, 2));
        console.log("Response Status:", response.status);
        
        if (!response.ok) {
            console.error("API Error Response:", result);
            return "Error occurred!";
        }
        
        // Check for various response scenarios
        if (result.candidates) {
            const candidate = result.candidates[0];
            console.log("Candidate:", candidate);
            
            if (candidate.finishReason) {
                console.log("Finish Reason:", candidate.finishReason);
            }
            
            if (candidate.finishReason === "SAFETY") {
                console.log("Content was blocked by safety filters");
                return "Content blocked by safety filters";
            }
            
            if (candidate.content && candidate.content.parts) {
                const output = candidate.content.parts[0]?.text;
                if (output) {
                    console.log("Successfully got response:", output);
                    return output;
                }
            }
        }
        
        console.log("No valid content found in response");
        return "No response";
        
    } catch (error) {
        console.error("Gemini API Error:", error);
        return "Error occurred!";
    }
}

function timeout(miliseconds) {
  return new Promise((resolve) => {
    setTimeout(() => {resolve()}, miliseconds)
  })
}

async function setupBrowser() {
  const viewportHeight = 800;
  const viewportWidth = 1080;
  const browser = await puppeteer.launch({ 
    headless: true, 
  args: ["--no-sandbox", "--disable-setuid-sandbox"]
});

  const page = await browser.newPage();
  await page.setDefaultNavigationTimeout(0); 
  await page.setViewport({width: viewportWidth, height: viewportHeight});
  
  page.on('console', async (msg) => {
   try {
     const msgArgs = msg.args();
     for (let i = 0; i < msgArgs.length; ++i) {
       try {
        const val = await msgArgs[i].jsonValue();
        console.log(val);
      } catch (err) {
        console.log("Console arg error:", err.message);
      }
    }
  } catch (outerErr) {
    console.log("Console event error:", outerErr.message);
  }
}); 

  return [browser, page]
}

async function twitterLogin(page, account) {
  console.log("🌐 Navigating to Twitter login...");
  await page.goto("https://twitter.com/i/flow/login", { waitUntil: "networkidle2" });

  // Type username
  await page.waitForSelector('[autocomplete="username"]');
  await page.focus('[autocomplete="username"]');
  await timeout(1000)
  await page.keyboard.type(account.username,{delay: 50})

  // Click Next button
  const buttons = await page.$$("[role=\"button\"]");
  let nextButton;
  for (let button of buttons) {
    const buttonText = await page.evaluate((el) => el.innerText, button)
    if (buttonText.indexOf("Next") > -1) {
      nextButton = button
      break;
    }
  }

  nextButton.click()

  await timeout(2000);

  // Check if Twitter asks for email/phone
  console.log("writing email/phone")
  await page.waitForSelector('[autocomplete=\"on"\]');
  await page.keyboard.type(account.email,{delay: 50})
  await page.keyboard.press('Enter');
  await timeout(2000)


  // Now wait for password
  console.log("writing password")
  await page.waitForSelector("[autocomplete=\"current-password\"]");
  await page.keyboard.type(account.password)
  await page.keyboard.press('Enter');
  await timeout(5000)
  
  await page.goto('https://twitter.com')

  const cookies = await page.cookies();
  fs.writeFileSync('./cookies.json', JSON.stringify(cookies, null, 2));
  console.log("Logged in and saved cookies");
}


async function findRandomReplyTweet(page,role) {
  const topic_prompt=`
    [INST]
   <<SYS>>
   You are a tpoic generator bot, you will be given a description of someone and you must generate a single topic that relates to the person's description.
  
   The topic must only be 1 or 2 words at the most
   Here is the person's description:
   ${role}

   ONLY RESPOND WITH TOPIC NOTHING ELSE
   <</SYS>>
   [/INST]
    `.trim()
	const topic=await llama2_request(topic_prompt)
	await page.goto(`https://twitter.com/search?q=${topic}&src=typed_query&f=top`)
	await page.waitForSelector("section[role=\"region\"] article [data-testid=\"tweetText\"]", { timeout: 0 })

	let [tweetText, tweetPageToRespondTo] = await page.evaluate(() => {
		const tweets = Array.from(document.querySelectorAll("section[role=\"region\"] article"))
		for (let i = 0; i < tweets.length; i++) {
			try {
				const tweetLink = Array.from(tweets[i].querySelectorAll("a")).filter((el) => {
					const link = el.getAttribute('href')
					return link.indexOf("/status/") > -1
				}).map((el) => {
					const link = `${window.location.origin}${el.getAttribute('href')}`
					return link
				})[0]

				const tweetText = tweets[i].querySelector("[data-testid=\"tweetText\"]").innerText
				return [tweetText, tweetLink];
			} catch(e) {
				console.log(e);
			}
			
		}
		return [null, null]
	})

	if (!tweetPageToRespondTo) {
		return;
	}

	return [tweetText, tweetPageToRespondTo]
}

async function replyGuyRoutine(page, account, role) {
  await page.goto(`https://x.com/${account}`, { waitUntil: "networkidle2" });
  await page.waitForSelector('article div[data-testid="tweetText"]', { timeout: 20000 });
  
  // Get the actual article elements, not just text
  const tweetElements = await page.$$('article');
  console.log(`Found ${tweetElements.length} tweet elements`);

  let twitterThreadPage = null;
  
  for (let tweetElement of tweetElements) {
    const hasText = await page.evaluate((tweet) => {
      const hasSocialContext = tweet.querySelector("[data-testid=\"socialContext\"]");
      if (hasSocialContext) {
        return false;
      }
      return !!tweet.querySelector("[data-testid=\"tweetText\"]");
    }, tweetElement);

    if (hasText) {
      twitterThreadPage = await page.evaluate((el) => {
        return Array.from(el.querySelectorAll("a")).filter((el) => {
          const link = el.getAttribute('href');
          return link && link.indexOf("/status/") > -1;
        }).map((el) => {
          const link = `${window.location.origin}${el.getAttribute('href')}`;
          return link;
        })[0];
      }, tweetElement);
      break;
    }
  }

  if (!twitterThreadPage) {
    console.log(`User (${account}) did not tweet anything`);
    return;
  }
  
  await page.goto(twitterThreadPage);
  await page.waitForSelector("section[role=\"region\"] article [data-testid=\"tweetText\"]");
  
  // Add proper error handling for tweetText
  let tweetText = await page.evaluate(() => {
    const element = document.querySelector("section[role=\"region\"] article [data-testid=\"tweetText\"]");
    return element ? element.innerText : null;
  });

  if (!tweetText) {
    console.log("Could not find tweet text on the page");
    return;
  }

  console.log("Original tweet text:", tweetText);
  
  // Now safe to call replace
  tweetText = tweetText.replace(/(?:https?|ftp):\/\/[\n\S]+/g, "");
  
  console.log("Cleaned tweet text:", tweetText);
  
  await replyToTwitterAccount(page, tweetText, role);
}

async function replyToTwitterAccount(page,tweet,role) {
  const reply_prompt=`
   [INST]
   <<SYS>>
   You are a twitter bot who assumes a role and replies to tweets assuming the role you have been given
   
   Here's the role you must assume:
   ${role}

   Here's the tweet you must respond to:
   ${tweet}
   
  Here's the tweet you must respond to:

   You must follow these rules:
   - Assume the role you have been given when generating your reply tweet.
   - Pick one of these types of contents for ypur tweet: engaging, funny, life advice, irrelevent, silly
   - Refer to the given tweet you are responding to directly.
   - Generate your tweet with no more than 200 characters
   - Generate in language same as language used in given tweet
   - Finally you must only respond with the tweet text
   <</SYS>>
   [/INST]
    `.trim()
  const response= await llama2_request(reply_prompt)
  console.log("Responding with:", response) 
  const debateBroAnswer = response;
  //console.log("Responding with:", debateBroAnswer)
  await page.waitForSelector("[data-testid=\"tweetTextarea_0_label\"]")
  const messageInput = await page.$("[data-testid=\"tweetTextarea_0_label\"]")
  await messageInput.click();
  await timeout(1000);
  await page.keyboard.type(debateBroAnswer.slice(0,250), {delay: 50});

  console.log("Clicking reply button")
  await timeout(2000);
  const replyBtn = await page.$("[data-testid=\"tweetButtonInline\"]");
  await replyBtn.click();
  try {
    await timeout(1000);
    await replyBtn.click();
  } catch(e) {
  }
  await timeout(1000);
}

async function postTweet (page,role){
  await page.goto('https://x.com/compose/post')
  const post_prompt=`
   [INST]
   <<SYS>>
   You are a twitter bot who assumes a role and generate engaging tweets assuming the role you have been given
   
   Here's the role you must assume:
   ${role}
   
   You must follow these rules:
   - Assume the role you have been given when generating your tweet.
   - Pick one of these types of contents for ypur tweet: engaging, funny, life advice, irrelevent, silly
   - Think of the random funny topics to tweet about
   - Generate your tweet with no more than 200 characters
   - Finally you must only respond with the tweet text
   <</SYS>>
   [/INST]
    `.trim()
  const response = await llama2_request(post_prompt)
	await page.waitForSelector("[data-testid=\"tweetTextarea_0_label\"]")
	const messageInput = await page.$("[data-testid=\"tweetTextarea_0_label\"]")
	await messageInput.click();
	await timeout(1000);
	await page.keyboard.type(response.slice(0, 250), {delay: 10});

	console.log("Clicking post button")
	await timeout(2000)
	const postBtn = await page.$("[role=\"dialog\"] [data-testid=\"tweetButton\"]");
	await postBtn.click();

	await timeout(5000);
	try {
		await postBtn.click();
	} catch(e) {

	}

}

// module.exports.handler= async function(event){
  
//   const [browser, page] = await setupBrowser()
//   await twitterLogin(page, event.credentials)
  
//   const role= event.bot_role

//   if (event.action.posting){
//     await postTweet(page,role)
//   }

//   if (event.action.random_reply){
//     const [tweetText, tweetPageToRespondTo]= await findRandomReplyTweet(page,role)
//     await page.goto(tweetPageToRespondTo)
//     await replyToTwitterAccount(page,tweetText,role)
//   }

//   if (event.action.reply_guy){
//     await replyGuyRoutine(page,event.action.reply_guy_account.split('@').join(""),role)
//   }
// }

module.exports.handler = async function(event) {
  let browser = null;
  
  try {
    const [browserInstance, page] = await setupBrowser();
    browser = browserInstance;
    
    await twitterLogin(page, event.credentials);
    
    const role = event.bot_role;

    if (event.action.posting) {
      console.log("Starting posting action...");
      await postTweet(page, role);
      console.log("Posting action completed");
    }

    if (event.action.random_reply) {
      console.log("Starting random reply action...");
      const result = await findRandomReplyTweet(page, role);
      if (result) {
        const [tweetText, tweetPageToRespondTo] = result;
        await page.goto(tweetPageToRespondTo);
        await replyToTwitterAccount(page, tweetText, role);
      }
      console.log("Random reply action completed");
    }

    if (event.action.reply_guy) {
      console.log("Starting reply guy action...");
      await replyGuyRoutine(page, event.action.reply_guy_account.split('@').join(""), role);
      console.log("Reply guy action completed");
    }
    
    console.log("All actions completed successfully");
    
  } catch (error) {
    console.error("Handler error:", error.message);
    console.error("Stack trace:", error.stack);
  } 
}