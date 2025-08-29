import streamlit as st
import json
import os
from dotenv import load_dotenv
from streamlit_javascript import st_javascript

load_dotenv()

def bot_event_payload(state, local_id):
    return {
        "bot_name": st.session_state.bot_form_name,
        "bot_role": st.session_state.bot_form_role,
        "interval": st.session_state.bot_form_interval,
        "action":{
            "posting": st.session_state.bot_form_action_posting,
            "random_reply": st.session_state.bot_form_action_random_reply,
            "reply_guy": st.session_state.bot_form_action_reply_guy,
            "reply_guy_account": st.session_state.bot_form_action_reply_guy_account,
        },
        "credentials": {
            "username": st.session_state.bot_form_credential_username,
            "email": st.session_state.bot_form_credential_email,
            "password": st.session_state.bot_form_credential_password,
        },
        "state": state,
        "user_id": local_id,
    }

def create_bot():
    event_payload=bot_event_payload("new", local_id)
    with open('./new_bots.json') as f:
        bots=json.load(f)
        print("current bot size:",len(bots))

    with open("./new_bots.json","w+") as f:
        bots.append(event_payload)
        json.dump(bots,f)
    
def stop_bot():
    pass

def restart_bot():
    pass

def delete_bot():
    pass

local_id = st_javascript("""
    let localId = window.localStorage.getItem("brobot_local_id")
    if (localId){
        return localId
    }else{
        const length = 10
        let result= '';
        const characters= 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        const charactersLength = characters.length;
        let counter = 0;
        while (counter <length ){
            result+= characters.charAt(Math.floor(Math.random()*charactersLength));
            counter +=1;      
        }
        localId = result
        window.localStorage.setItem("brobot_local_id",result)
        return localId
    }                  
""")

st.title('Bot Bro')
st.markdown("Made By PULSE PVT LTD")

st.divider()
st.markdown('# Your Bots')

no_bot_message="You have not created any twitter (X) bots yet"

bots=[]
with open('./all_bots.json') as f:
        bots=json.load(f)
        print("current bot size:",len(bots))

user_bots = []
for bot in bots:
    if bot['user_id'] == local_id:
        user_bots.append(bot)
        
if len(user_bots) >0:
    st.session_state["bots"] = user_bots
else:
    st.markdown(no_bot_message)

if bots in st.session_state and st.session_state["bots"]:
    for i, bot in enumerate(st.session_state["bots"]):
        st.markdown(f"- {bot['bot_name']}: {bot['bot_role']}",key=i)

st.divider()
st.markdown("## Create a Twitter Bot")
st.session_state.bot_form_name=st.text_input(
    "Bot Name",
    placeholder="(e.g XYZ Reply Guy Bot)"
)

st.session_state.bot_form_role=st.text_area(
    "Bot Role",
    placeholder="What does your bot do?",
    max_chars=250
)

st.markdown("# Bot Actions")
st.session_state.bot_form_action_posting=st.toggle("Make a post to regular time interval")
st.session_state.bot_form_action_random_reply=st.toggle("Reply to Random Twitter User")
st.session_state.bot_form_action_reply_guy=st.toggle("Reply to specific Twitter User")
if st.session_state.bot_form_action_reply_guy:
    st.session_state.bot_form_action_reply_guy_account=st.text_input(
    "Account to Reply to",
    placeholder="(e.g @XYZ)"
)

st.session_state.bot_form_interval=st.slider("interval (in minutes)",min_value=1,max_value=100)
st.markdown("### Bot Account Credentials")
st.markdown("You need to create bot account first")
st.session_state.bot_form_credential_username=st.text_input(
    "User Name",
    placeholder="Enter your Bot's Username first"
)
st.session_state.bot_form_credential_email=st.text_input(
    "email",
    placeholder="please enter your bot's email",
)
st.session_state.bot_form_credential_password=st.text_input(
    "password",
    placeholder="Enter your Bot's password",
    type='password'
)

st.button("Create Bot",type="primary",on_click=create_bot,use_container_width=True,key='create-bot')
