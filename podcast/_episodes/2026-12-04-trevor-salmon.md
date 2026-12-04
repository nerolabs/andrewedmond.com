---
title: "Trevor Salmon: the ghost bus hunter"
slug: trevor-salmon
date: 2026-12-04
episode: 2
guest: Trevor Salmon
guestRole: Builder of RooTrue.ie; formerly at Twitch
youtube: https://www.youtube.com/watch?v=MXgGdaB-_Uw
description: Trevor Salmon measures every bus in Dublin with Claude, including the ones with no tracked bus.
photo: /podcast/assets/2026-12-04-trevor-salmon.jpg
photoAlt: Trevor Salmon and Andrew Edmond in conversation on Lab Notes
duration: "10:25"
---

## Summary

Trevor Salmon and I worked together at Twitch. Since May he's been measuring every bus in Dublin with Claude, including the ones with no tracked bus: the "ghost buses" that sit on the departure board with no bus behind them on the GPS. His site is RooTrue.ie, and he's on [LinkedIn](https://www.linkedin.com/in/trevor-salmon/).

Trevor doesn't write code by hand. He directs Claude, then checks its work against what actually happens on the street. As a kid he played Transport Tycoon and SimCity for hours. Now he does it with a real city's data. In his words, Claude "lays the foundations", and his own knowledge of the buses does the rest.

We talk about the number he chose not to publish because it would have been unfair to the operators, the journalist who wanted a different story from the one he'd prepared, and why he questions everything Claude tells him. His one rule: size it up. Test a claim on seven days of journeys, not one.

## Chapters

- 0:00 Ghost buses
- 0:47 Every contact is a defect
- 1:23 Why buses: Transport Tycoon and SimCity
- 2:21 The number he chose not to publish
- 3:18 The journalist who wanted a different story
- 4:14 Question everything Claude tells you
- 6:21 Apply AI to what you already know
- 7:38 His one rule: size it up
- 9:20 Quickfire round

## Links

- [RooTrue](https://rootrue.ie)

## Shorts

- [The ghost bus hunter of Dublin](https://www.youtube.com/shorts/pvYS54cM5Is)

## Transcript

**Trevor:** Well, we have an issue where buses will say that they're operating, but they never actually turn up at the bus stop. People look on the departure boards at bus stops, or they'll look on their phone, or at the official website to look at the timetables. There the bus will say that it's scheduled, or there will be a countdown to a bus arriving, but it never...

**Andrew:** It is a ghost bus. It is a ghost bus. Welcome to Lab Notes. I'm Andrew Edmond. My guest today is Trevor Salmon, who I worked together with at Twitch. And since May, he's been measuring every bus in Dublin with AI, including the ones that never show up.

**Trevor:** One thing that was always interesting, and I really took to heart no matter what position I was in, was thinking of every contact as a defect in our system. When I was addressing these contacts, I kept in my head: why was the customer contacting us, and can we do better? That was something I always took to heart no matter what I was doing, even if it was a really lousy Saturday where I was working the weekend shift and I'd rather be outside.

**Andrew:** You mean people don't just load up their contact support form for fun? They do it because they actually have a reason to? Why buses, out of all things? Why transportation? What's the site called? Where can I find it?

**Trevor:** Yeah, so it's just rootrue.ie, if you Google it. My pronunciation isn't the best, but...

**Andrew:** Oh, it'll be down below.

**Trevor:** Okay, it'll be linked. So yeah, why buses? Well, it came for me from two or three ways, really. As a kid, I used to be fascinated with games like Transport Tycoon and SimCity.

**Andrew:** Okay, now this makes sense.

**Trevor:** Yeah, like planning road networks, getting goods from A to B efficiently. I was fascinated as a kid with those sorts of games. I'd spend hours upon hours playing those.

**Andrew:** And now you get to do it in the real world, with large data sets and AI. That's cool.

**Trevor:** Yeah. I really wanted to publish something about buses that start late or end early, because that genuinely is also a problem that commuters face. A bus doesn't run the full route, and they don't get notified of this through the apps or on the real-time public displays at stops. I really wanted to quantify this issue, to say that X percent of buses finish early. But from what was happening on the feed, and what I noticed on the ground at the stops myself, I figured out that buses can just start late. So realistically, I couldn't publish that figure. It was very disappointing for me, but it would have been very unfair to the operators, and I don't like to do that.

**Andrew:** Right.

**Trevor:** I did an interview for them. I wouldn't say that it went the best, because I honestly thought they were going to quiz me on the methodologies. I was really prepared for "how do you measure this, how do you make sure that it's correct". I was so focused on that, I spent literally the night before preparing for it, and it turns out they didn't quiz me one time on how it actually operates. They were more focused on the people story of it.

**Andrew:** Yeah, for sure. But that was your intention too, right? You have the same intention, to tell the people story. You just weren't prepared for this particular journalist.

**Trevor:** No. I completely misjudged what that particular journalist was really focused on. I thought they were going to grill me on the methodologies. I was so prepared for that, you know? But that was an important life lesson.

**Andrew:** I once said that if you're a fool, AI makes you twice the fool. And if you're a critical thinker, it makes you twice the critical thinker.

**Trevor:** Yeah. Some of the simplest questions I've asked have caught it out, just by thinking: is this how the real world operates? It was pretty confident that a methodology was the best way of measuring things, and it turns out that by saying "put the data points of this bus on a map", a physical map of where the points were tracking, Claude completely said: "Oh no, I'm sorry, this is totally incorrect. You're right to ask that."

**Andrew:** Interesting. So it takes that accuracy, which leads into something I heard you say before: you question everything. Even with the best models, you have to question everything. So here you're dealing with this super hyper-capable tool that is doing more work than you could possibly imagine, but you still have to question it. Would you consider that a key skill you need to work with AI, to develop a website like RooTrue or any other advanced, complicated tool like you have?

**Trevor:** Absolutely, it is. And there are added complexities with the feed that I'm working with. The feed can relay answers to Claude that make it seem it's right, but it's giving the wrong answers, because Claude initially treats the feed as the ground truth. You need to be a critical thinker. You need to spot trends yourself. You need to push back on it when you think something is fishy. You need to test your own methodologies by going in person and seeing what actually happens. I never treat what Claude outputs as the ground truth. Always give things a second glance, from an independent point of view. I've established ground rules with it through those learning experiences. It really comes down to questioning things, establishing a methodology, doing the ground research. Claude is enabling what I would describe as a non-technical person such as myself. It lays the foundations, but you need to have a good understanding. There's this saying, domain knowledge: apply AI to your domain knowledge and you will go very well. And I think that's the truth.

**Andrew:** Yeah. I read somewhere, someone said: I asked Claude a question and it gave me a perfect response about something I don't know anything about. And then I asked it a question about something I know a lot about, and it did not give me a great response. The only difference was that I happened to know how to evaluate whether it was a great response or not. I have domain knowledge. Pick one thing, one rule that you'd give to everyone, that changed the way you work with Claude.

**Trevor:** Well, when you're sizing something up. I used to ask Claude: are you confident that this will work? Are you confident that this applies to the whole data set that I have? Can we solve this problem? And sometimes, and I don't know if it's because the old models weren't as good as they are now, it would straight up answer: "Yes, this is a brilliant idea." Not verbatim, of course, but it would say it was confident it would work. One thing I have in my CLAUDE.md now is sizing things up. So: examine a sample of the past seven days' worth of journeys. Don't just apply it to one particular journey. Don't pick your answer based on one specific use case. Size things up, measure things from a larger data set than just what you're working with immediately and what you're quizzing Claude about. That has helped me avoid many, many mistakes. When I asked Claude "are you sure this works across a bigger date range, or a bigger bus route?", it changed its answer.

**Andrew:** Friend, are you ready for our quickfire round?

**Trevor:** Let's go for it.

**Andrew:** All right. Japanese online dart machines in Irish pubs. Still a dream, or are you going to make that happen?

**Trevor:** No, not gonna happen.

**Andrew:** All right. Next question. A whole Serrano ham in your carry-on. How would you do that?

**Trevor:** Hold luggage.

**Andrew:** One thing that Claude says that drives you mad. Mine is "load-bearing". Stop saying that phrase. One thing that Claude says that drives you mad.

**Trevor:** I've got all those filtered out in my CLAUDE.md.

**Andrew:** It's almost like blocking a phone number. I don't want to hear from that person. Just don't say that phrase ever again.
